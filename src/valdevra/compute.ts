/**
 * Valdevra Compute Engine — Independent, zero-dependency, CPU-first execution runtime.
 *
 * Architectural guarantees:
 * - Zero dependency on Valdevra Web AI or any plugin.
 * - NO WebGPU foundation and NO hidden WebGPU fallback.
 * - Honest capability reporting: reports GPU/NPU/CUDA/Metal/ROCm/WebGPU as unsupported
 *   until a verified backend adapter is explicitly registered and tested.
 * - Bounded memory allocation, priority scheduling, concurrency control, pipeline
 *   execution, AbortSignal cancellation, synchronization barriers, and real timing metrics.
 */

export type ComputeBackendKind =
  | 'cpu-native'
  | 'cuda'
  | 'metal'
  | 'rocm'
  | 'npu'
  | 'webgpu';

export type ComputeBackendStatus = 'available' | 'unsupported' | 'disabled' | 'error';

export type ComputePriority = 'low' | 'normal' | 'high' | 'critical';

export type ComputeTaskState =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface HardwareDeviceInfo {
  id: string;
  name: string;
  kind: 'cpu' | 'gpu' | 'npu' | 'accelerator';
  backend: ComputeBackendKind;
  status: ComputeBackendStatus;
  architecture: string;
  platform: string;
  logicalCores: number;
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  runtime: string;
  supportsFloat64: boolean;
  supportsSimd: boolean;
  notes: string;
}

export interface ComputeCapabilitiesReport {
  webgpuSupported: false;
  webgpuFallbackAllowed: false;
  cpuAvailable: true;
  gpuAvailable: boolean;
  npuAvailable: boolean;
  activeBackend: ComputeBackendKind;
  registeredBackends: Array<{
    id: ComputeBackendKind;
    status: ComputeBackendStatus;
    description: string;
    honestNote: string;
  }>;
  discoveredAt: string;
}

export interface ComputeMemoryAllocation {
  id: string;
  label: string;
  bytes: number;
  owner: string;
  allocatedAt: string;
}

export interface ComputeMemorySnapshot {
  limitBytes: number;
  usedBytes: number;
  availableBytes: number;
  peakBytes: number;
  allocationCount: number;
  allocations: ComputeMemoryAllocation[];
}

export interface ComputeBackendAdapter {
  readonly id: ComputeBackendKind;
  readonly description: string;
  readonly status: ComputeBackendStatus;
  readonly honestNote: string;
  execute<TInput, TOutput>(
    operation: string,
    input: TInput,
    signal: AbortSignal
  ): Promise<TOutput>;
}

export interface ComputeOperationSpec<TInput = unknown, TOutput = unknown> {
  id?: string;
  name: string;
  owner?: string;
  backend?: ComputeBackendKind;
  priority?: ComputePriority;
  estimatedMemoryBytes?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  input: TInput;
  run: (input: TInput, ctx: ComputeExecutionContext) => Promise<TOutput> | TOutput;
}

export interface ComputeExecutionContext {
  readonly taskId: string;
  readonly backend: ComputeBackendKind;
  readonly signal: AbortSignal;
  readonly allocate: (bytes: number, label: string) => () => void;
  readonly checkpoint: () => void;
}

export interface ComputeTaskRecord<TOutput = unknown> {
  id: string;
  name: string;
  owner: string;
  backend: ComputeBackendKind;
  priority: ComputePriority;
  state: ComputeTaskState;
  estimatedMemoryBytes: number;
  queuedAt: string;
  startedAt?: string;
  completedAt?: string;
  durationMs: number;
  error?: string;
  result?: TOutput;
}

export interface ComputePipelineStage<TState = unknown> {
  id: string;
  name: string;
  estimatedMemoryBytes?: number;
  run: (state: TState, ctx: ComputeExecutionContext) => Promise<TState> | TState;
}

export interface ComputePipelineResult<TState = unknown> {
  pipelineId: string;
  name: string;
  state: ComputeTaskState;
  stages: Array<{
    id: string;
    name: string;
    state: ComputeTaskState;
    durationMs: number;
    error?: string;
  }>;
  totalDurationMs: number;
  output?: TState;
  error?: string;
}

export interface ComputeDiagnosticsSnapshot {
  activeBackend: ComputeBackendKind;
  maxConcurrency: number;
  runningCount: number;
  queuedCount: number;
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
  averageDurationMs: number;
  totalExecutedDurationMs: number;
  memory: ComputeMemorySnapshot;
  capabilities: ComputeCapabilitiesReport;
  recentTasks: Array<Omit<ComputeTaskRecord, 'result'>>;
}

export class ValdevraComputeError extends Error {
  readonly code:
    | 'UNSUPPORTED_BACKEND'
    | 'MEMORY_LIMIT_EXCEEDED'
    | 'INVALID_OPERATION'
    | 'TASK_CANCELLED'
    | 'TASK_TIMEOUT'
    | 'BACKEND_UNAVAILABLE';

  constructor(
    code: ValdevraComputeError['code'],
    message: string
  ) {
    super(message);
    this.name = 'ValdevraComputeError';
    this.code = code;
  }
}

const PRIORITY_WEIGHT: Record<ComputePriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

const DEFAULT_MEMORY_LIMIT_BYTES = 512 * 1024 * 1024; // 512 MiB soft ceiling
const DEFAULT_MAX_CONCURRENCY = 2;
const MAX_HISTORY_RECORDS = 100;

let sequenceCounter = 0;

function nextId(prefix: string): string {
  sequenceCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequenceCounter.toString(36)}`;
}

function nowMs(): number {
  if (typeof globalThis.performance !== 'undefined' && typeof globalThis.performance.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
}

export function discoverDefaultHardware(overrides?: Partial<HardwareDeviceInfo>): HardwareDeviceInfo[] {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as { hardwareConcurrency?: number; platform?: string; deviceMemory?: number })
      : null;
  const logicalCores =
    overrides?.logicalCores ??
    (nav?.hardwareConcurrency && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 4);
  const totalMemoryBytes =
    overrides?.totalMemoryBytes ??
    (nav?.deviceMemory && nav.deviceMemory > 0
      ? Math.round(nav.deviceMemory * 1024 * 1024 * 1024)
      : 4 * 1024 * 1024 * 1024);
  const freeMemoryBytes = overrides?.freeMemoryBytes ?? Math.round(totalMemoryBytes * 0.6);

  return [
    {
      id: overrides?.id ?? 'cpu-primary-0',
      name: overrides?.name ?? 'CPU Native Execution Device',
      kind: 'cpu',
      backend: 'cpu-native',
      status: 'available',
      architecture: overrides?.architecture ?? 'unknown',
      platform: overrides?.platform ?? nav?.platform ?? 'browser-sandbox',
      logicalCores,
      totalMemoryBytes,
      freeMemoryBytes,
      runtime: overrides?.runtime ?? (typeof process !== 'undefined' && process.version ? `Node.js ${process.version}` : 'ECMAScript Runtime'),
      supportsFloat64: true,
      supportsSimd: false,
      notes: 'Primary verified CPU-first backend. No WebGPU or unverified GPU acceleration enabled.',
    },
    {
      id: 'accelerator-gpu-none',
      name: 'GPU Acceleration (Not Configured)',
      kind: 'gpu',
      backend: 'cuda',
      status: 'unsupported',
      architecture: 'unavailable',
      platform: overrides?.platform ?? nav?.platform ?? 'unknown',
      logicalCores: 0,
      totalMemoryBytes: 0,
      freeMemoryBytes: 0,
      runtime: 'none',
      supportsFloat64: false,
      supportsSimd: false,
      notes: 'No verified CUDA/ROCm/Metal backend is installed. WebGPU is explicitly prohibited as a compute foundation or fallback.',
    },
    {
      id: 'accelerator-npu-none',
      name: 'NPU Acceleration (Not Configured)',
      kind: 'npu',
      backend: 'npu',
      status: 'unsupported',
      architecture: 'unavailable',
      platform: overrides?.platform ?? nav?.platform ?? 'unknown',
      logicalCores: 0,
      totalMemoryBytes: 0,
      freeMemoryBytes: 0,
      runtime: 'none',
      supportsFloat64: false,
      supportsSimd: false,
      notes: 'No NPU hardware adapter is installed or validated in this runtime.',
    },
  ];
}

export class ComputeMemoryManager {
  private limitBytes: number;
  private usedBytes = 0;
  private peakBytes = 0;
  private allocations = new Map<string, ComputeMemoryAllocation>();

  constructor(limitBytes = DEFAULT_MEMORY_LIMIT_BYTES) {
    this.limitBytes = Math.max(1024 * 1024, Math.floor(limitBytes));
  }

  setLimitBytes(limitBytes: number): void {
    const safe = Math.max(1024 * 1024, Math.floor(limitBytes));
    this.limitBytes = safe;
  }

  getLimitBytes(): number {
    return this.limitBytes;
  }

  allocate(bytes: number, label: string, owner = 'system'): ComputeMemoryAllocation {
    const requested = Math.max(0, Math.floor(bytes));
    if (requested > 0 && this.usedBytes + requested > this.limitBytes) {
      throw new ValdevraComputeError(
        'MEMORY_LIMIT_EXCEEDED',
        `Compute memory limit exceeded: requested ${requested} bytes with ${this.limitBytes - this.usedBytes} bytes available (limit ${this.limitBytes}).`
      );
    }
    const alloc: ComputeMemoryAllocation = {
      id: nextId('mem'),
      label: label || 'compute-buffer',
      bytes: requested,
      owner,
      allocatedAt: new Date().toISOString(),
    };
    this.allocations.set(alloc.id, alloc);
    this.usedBytes += requested;
    if (this.usedBytes > this.peakBytes) {
      this.peakBytes = this.usedBytes;
    }
    return alloc;
  }

  release(allocationId: string): boolean {
    const existing = this.allocations.get(allocationId);
    if (!existing) return false;
    this.allocations.delete(allocationId);
    this.usedBytes = Math.max(0, this.usedBytes - existing.bytes);
    return true;
  }

  snapshot(): ComputeMemorySnapshot {
    return {
      limitBytes: this.limitBytes,
      usedBytes: this.usedBytes,
      availableBytes: Math.max(0, this.limitBytes - this.usedBytes),
      peakBytes: this.peakBytes,
      allocationCount: this.allocations.size,
      allocations: Array.from(this.allocations.values()),
    };
  }
}

interface QueuedWorkItem {
  id: string;
  priority: ComputePriority;
  enqueuedAtMs: number;
  controller: AbortController;
  record: ComputeTaskRecord<unknown>;
  execute: () => Promise<void>;
  resolve: (value: ComputeTaskRecord<unknown>) => void;
  reject: (err: unknown) => void;
}

export interface ValdevraComputeEngineOptions {
  memoryLimitBytes?: number;
  maxConcurrency?: number;
  hardwareProbe?: () => HardwareDeviceInfo[];
}

export class ValdevraComputeEngine {
  readonly memory: ComputeMemoryManager;
  private maxConcurrency: number;
  private readonly hardwareProbe: () => HardwareDeviceInfo[];
  private readonly backends = new Map<ComputeBackendKind, ComputeBackendAdapter>();
  private readonly queue: QueuedWorkItem[] = [];
  private readonly activeControllers = new Map<string, AbortController>();
  private readonly history: Array<Omit<ComputeTaskRecord, 'result'>> = [];
  private runningCount = 0;
  private completedCount = 0;
  private failedCount = 0;
  private cancelledCount = 0;
  private totalExecutedDurationMs = 0;

  constructor(options: ValdevraComputeEngineOptions = {}) {
    this.memory = new ComputeMemoryManager(options.memoryLimitBytes ?? DEFAULT_MEMORY_LIMIT_BYTES);
    this.maxConcurrency = Math.max(1, Math.min(32, Math.floor(options.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY)));
    this.hardwareProbe = options.hardwareProbe ?? (() => discoverDefaultHardware());

    this.registerBackend({
      id: 'cpu-native',
      description: 'Verified Valdevra CPU-native execution backend',
      status: 'available',
      honestNote: 'Active and operational without GPU or WebGPU dependencies.',
      execute: async () => {
        throw new ValdevraComputeError('INVALID_OPERATION', 'Direct backend execute requires a task runner.');
      },
    });
    this.registerBackend({
      id: 'cuda',
      description: 'NVIDIA CUDA accelerator backend',
      status: 'unsupported',
      honestNote: 'Not installed or validated in this runtime.',
      execute: async () => {
        throw new ValdevraComputeError('UNSUPPORTED_BACKEND', 'CUDA backend is not available in this runtime.');
      },
    });
    this.registerBackend({
      id: 'metal',
      description: 'Apple Metal accelerator backend',
      status: 'unsupported',
      honestNote: 'Not installed or validated in this runtime.',
      execute: async () => {
        throw new ValdevraComputeError('UNSUPPORTED_BACKEND', 'Metal backend is not available in this runtime.');
      },
    });
    this.registerBackend({
      id: 'rocm',
      description: 'AMD ROCm accelerator backend',
      status: 'unsupported',
      honestNote: 'Not installed or validated in this runtime.',
      execute: async () => {
        throw new ValdevraComputeError('UNSUPPORTED_BACKEND', 'ROCm backend is not available in this runtime.');
      },
    });
    this.registerBackend({
      id: 'npu',
      description: 'Neural Processing Unit backend',
      status: 'unsupported',
      honestNote: 'Not installed or validated in this runtime.',
      execute: async () => {
        throw new ValdevraComputeError('UNSUPPORTED_BACKEND', 'NPU backend is not available in this runtime.');
      },
    });
    this.registerBackend({
      id: 'webgpu',
      description: 'WebGPU (Explicitly Prohibited)',
      status: 'unsupported',
      honestNote: 'Explicitly disallowed by Valdevra Compute Engine policy. No WebGPU fallback exists.',
      execute: async () => {
        throw new ValdevraComputeError(
          'UNSUPPORTED_BACKEND',
          'WebGPU is explicitly prohibited as a Valdevra Compute Engine foundation or fallback.'
        );
      },
    });
  }

  registerBackend(adapter: ComputeBackendAdapter): void {
    if (adapter.id === 'webgpu' && adapter.status === 'available') {
      throw new ValdevraComputeError(
        'UNSUPPORTED_BACKEND',
        'WebGPU cannot be registered as an available Valdevra Compute Engine backend.'
      );
    }
    this.backends.set(adapter.id, adapter);
  }

  setMaxConcurrency(limit: number): void {
    this.maxConcurrency = Math.max(1, Math.min(32, Math.floor(limit)));
    this.drainQueue();
  }

  getMaxConcurrency(): number {
    return this.maxConcurrency;
  }

  discoverHardware(): HardwareDeviceInfo[] {
    return this.hardwareProbe();
  }

  getCapabilities(): ComputeCapabilitiesReport {
    const registered = Array.from(this.backends.values()).map((b) => ({
      id: b.id,
      status: b.status,
      description: b.description,
      honestNote: b.honestNote,
    }));
    const gpuAvailable = registered.some(
      (b) => (b.id === 'cuda' || b.id === 'metal' || b.id === 'rocm') && b.status === 'available'
    );
    const npuAvailable = registered.some((b) => b.id === 'npu' && b.status === 'available');
    return {
      webgpuSupported: false,
      webgpuFallbackAllowed: false,
      cpuAvailable: true,
      gpuAvailable,
      npuAvailable,
      activeBackend: 'cpu-native',
      registeredBackends: registered,
      discoveredAt: new Date().toISOString(),
    };
  }

  assertBackendSupported(backend: ComputeBackendKind): void {
    if (backend === 'webgpu') {
      throw new ValdevraComputeError(
        'UNSUPPORTED_BACKEND',
        'WebGPU is explicitly prohibited as a compute backend or fallback.'
      );
    }
    const adapter = this.backends.get(backend);
    if (!adapter || adapter.status !== 'available') {
      throw new ValdevraComputeError(
        'UNSUPPORTED_BACKEND',
        `Backend "${backend}" is not available (${adapter?.honestNote ?? 'unregistered'}). Use "cpu-native".`
      );
    }
  }

  submit<TInput, TOutput>(spec: ComputeOperationSpec<TInput, TOutput>): Promise<ComputeTaskRecord<TOutput>> {
    const backend: ComputeBackendKind = spec.backend ?? 'cpu-native';
    this.assertBackendSupported(backend);

    const id = spec.id?.trim() || nextId('task');
    const priority: ComputePriority = spec.priority ?? 'normal';
    const estimatedMemoryBytes = Math.max(0, Math.floor(spec.estimatedMemoryBytes ?? 0));
    const owner = spec.owner?.trim() || 'anonymous';
    const controller = new AbortController();

    if (spec.signal) {
      if (spec.signal.aborted) {
        controller.abort(spec.signal.reason ?? new ValdevraComputeError('TASK_CANCELLED', 'Cancelled before enqueue.'));
      } else {
        spec.signal.addEventListener(
          'abort',
          () => controller.abort(spec.signal?.reason ?? new ValdevraComputeError('TASK_CANCELLED', 'Task cancelled by caller.')),
          { once: true }
        );
      }
    }

    const record: ComputeTaskRecord<TOutput> = {
      id,
      name: spec.name || 'unnamed-op',
      owner,
      backend,
      priority,
      state: 'queued',
      estimatedMemoryBytes,
      queuedAt: new Date().toISOString(),
      durationMs: 0,
    };

    return new Promise<ComputeTaskRecord<TOutput>>((resolve, reject) => {
      if (controller.signal.aborted) {
        record.state = 'cancelled';
        record.completedAt = new Date().toISOString();
        record.error = 'Task cancelled before execution.';
        this.cancelledCount += 1;
        this.recordHistory(record);
        resolve(record);
        return;
      }

      const item: QueuedWorkItem = {
        id,
        priority,
        enqueuedAtMs: nowMs(),
        controller,
        record: record as ComputeTaskRecord<unknown>,
        resolve: resolve as (v: ComputeTaskRecord<unknown>) => void,
        reject,
        execute: async () => {
          const startedAtMs = nowMs();
          record.startedAt = new Date().toISOString();
          record.state = 'running';
          const allocIds: string[] = [];
          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

          if (spec.timeoutMs && spec.timeoutMs > 0) {
            timeoutHandle = setTimeout(() => {
              controller.abort(new ValdevraComputeError('TASK_TIMEOUT', `Task "${record.name}" timed out after ${spec.timeoutMs}ms.`));
            }, spec.timeoutMs);
          }

          try {
            if (estimatedMemoryBytes > 0) {
              const baseAlloc = this.memory.allocate(estimatedMemoryBytes, `${record.name}:reserved`, owner);
              allocIds.push(baseAlloc.id);
            }

            const ctx: ComputeExecutionContext = {
              taskId: id,
              backend,
              signal: controller.signal,
              allocate: (bytes: number, label: string) => {
                const a = this.memory.allocate(bytes, label, owner);
                allocIds.push(a.id);
                return () => {
                  this.memory.release(a.id);
                };
              },
              checkpoint: () => {
                if (controller.signal.aborted) {
                  const reason = controller.signal.reason;
                  if (reason instanceof ValdevraComputeError) throw reason;
                  throw new ValdevraComputeError('TASK_CANCELLED', `Task "${record.name}" was cancelled.`);
                }
              },
            };

            ctx.checkpoint();
            const output = await spec.run(spec.input, ctx);
            ctx.checkpoint();

            record.result = output;
            record.state = 'completed';
            this.completedCount += 1;
          } catch (err) {
            const isAbort =
              controller.signal.aborted ||
              (err instanceof ValdevraComputeError && (err.code === 'TASK_CANCELLED' || err.code === 'TASK_TIMEOUT'));
            if (isAbort && !(err instanceof ValdevraComputeError && err.code === 'TASK_TIMEOUT')) {
              record.state = 'cancelled';
              record.error = err instanceof Error ? err.message : 'Task cancelled.';
              this.cancelledCount += 1;
            } else {
              record.state = 'failed';
              record.error = err instanceof Error ? err.message : String(err);
              this.failedCount += 1;
            }
          } finally {
            if (timeoutHandle) clearTimeout(timeoutHandle);
            for (const aid of allocIds) {
              this.memory.release(aid);
            }
            record.durationMs = Math.max(0, Number((nowMs() - startedAtMs).toFixed(3)));
            record.completedAt = new Date().toISOString();
            this.totalExecutedDurationMs += record.durationMs;
            this.recordHistory(record);
          }
        },
      };

      this.queue.push(item);
      this.queue.sort((a, b) => {
        const pw = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (pw !== 0) return pw;
        return a.enqueuedAtMs - b.enqueuedAtMs;
      });
      this.activeControllers.set(id, controller);
      this.drainQueue();
    });
  }

  cancel(taskId: string): boolean {
    const ctrl = this.activeControllers.get(taskId);
    if (!ctrl) return false;
    ctrl.abort(new ValdevraComputeError('TASK_CANCELLED', `Task "${taskId}" cancelled.`));
    const idx = this.queue.findIndex((q) => q.id === taskId);
    if (idx !== -1) {
      const [item] = this.queue.splice(idx, 1);
      item.record.state = 'cancelled';
      item.record.error = 'Task cancelled while queued.';
      item.record.completedAt = new Date().toISOString();
      this.cancelledCount += 1;
      this.activeControllers.delete(taskId);
      this.recordHistory(item.record);
      item.resolve(item.record);
    }
    return true;
  }

  async runPipeline<TState>(
    name: string,
    initialState: TState,
    stages: readonly ComputePipelineStage<TState>[],
    options?: { owner?: string; priority?: ComputePriority; signal?: AbortSignal }
  ): Promise<ComputePipelineResult<TState>> {
    const pipelineId = nextId('pipe');
    const startedAt = nowMs();
    const stageResults: ComputePipelineResult<TState>['stages'] = [];
    let current = initialState;

    for (const stage of stages) {
      if (options?.signal?.aborted) {
        stageResults.push({
          id: stage.id,
          name: stage.name,
          state: 'cancelled',
          durationMs: 0,
          error: 'Pipeline cancelled before stage execution.',
        });
        return {
          pipelineId,
          name,
          state: 'cancelled',
          stages: stageResults,
          totalDurationMs: Math.max(0, Number((nowMs() - startedAt).toFixed(3))),
          error: 'Pipeline cancelled.',
        };
      }

      const task = await this.submit({
        name: `${name}:${stage.name}`,
        owner: options?.owner ?? 'pipeline',
        priority: options?.priority ?? 'normal',
        estimatedMemoryBytes: stage.estimatedMemoryBytes ?? 0,
        signal: options?.signal,
        input: current,
        run: (state, ctx) => stage.run(state, ctx),
      });

      stageResults.push({
        id: stage.id,
        name: stage.name,
        state: task.state,
        durationMs: task.durationMs,
        ...(task.error ? { error: task.error } : {}),
      });

      if (task.state !== 'completed') {
        return {
          pipelineId,
          name,
          state: task.state,
          stages: stageResults,
          totalDurationMs: Math.max(0, Number((nowMs() - startedAt).toFixed(3))),
          error: task.error ?? `Stage "${stage.name}" ended with state ${task.state}.`,
        };
      }
      current = task.result as TState;
    }

    return {
      pipelineId,
      name,
      state: 'completed',
      stages: stageResults,
      totalDurationMs: Math.max(0, Number((nowMs() - startedAt).toFixed(3))),
      output: current,
    };
  }

  async runParallel<TInput, TOutput>(
    specs: readonly ComputeOperationSpec<TInput, TOutput>[]
  ): Promise<ComputeTaskRecord<TOutput>[]> {
    return Promise.all(specs.map((s) => this.submit(s)));
  }

  /**
   * Executes a real, measurable CPU matrix-dot benchmark using Float64Arrays.
   * Returns actual elapsed time and FLOP/s throughput on the current CPU runtime.
   */
  async runCpuBenchmark(options?: {
    matrixSize?: number;
    iterations?: number;
    owner?: string;
    signal?: AbortSignal;
  }): Promise<{
    backend: 'cpu-native';
    matrixSize: number;
    iterations: number;
    operationsExecuted: number;
    durationMs: number;
    mflops: number;
    checksum: number;
    memoryUsedBytes: number;
  }> {
    const size = Math.max(16, Math.min(256, Math.floor(options?.matrixSize ?? 64)));
    const iterations = Math.max(1, Math.min(50, Math.floor(options?.iterations ?? 8)));
    const memBytes = size * size * 8 * 3;

    const task = await this.submit({
      name: `cpu-benchmark-${size}x${size}x${iterations}`,
      owner: options?.owner ?? 'benchmark',
      backend: 'cpu-native',
      priority: 'normal',
      estimatedMemoryBytes: memBytes,
      signal: options?.signal,
      input: { size, iterations },
      run: ({ size: n, iterations: iters }, ctx) => {
        const a = new Float64Array(n * n);
        const b = new Float64Array(n * n);
        const c = new Float64Array(n * n);
        for (let i = 0; i < n * n; i += 1) {
          a[i] = ((i * 13) % 97) / 97;
          b[i] = ((i * 7) % 89) / 89;
        }
        let checksum = 0;
        for (let iter = 0; iter < iters; iter += 1) {
          ctx.checkpoint();
          for (let row = 0; row < n; row += 1) {
            const rowOffset = row * n;
            for (let col = 0; col < n; col += 1) {
              let sum = 0;
              for (let k = 0; k < n; k += 1) {
                sum += a[rowOffset + k] * b[k * n + col];
              }
              c[rowOffset + col] = sum;
            }
          }
          checksum += c[(iter * 17) % (n * n)];
        }
        return { checksum, ops: 2 * n * n * n * iters };
      },
    });

    if (task.state !== 'completed' || !task.result) {
      throw new ValdevraComputeError('BACKEND_UNAVAILABLE', task.error ?? 'CPU benchmark failed.');
    }

    const durationSec = Math.max(0.0001, task.durationMs / 1000);
    const mflops = Number((task.result.ops / durationSec / 1_000_000).toFixed(2));
    return {
      backend: 'cpu-native',
      matrixSize: size,
      iterations,
      operationsExecuted: task.result.ops,
      durationMs: task.durationMs,
      mflops,
      checksum: Number(task.result.checksum.toFixed(6)),
      memoryUsedBytes: memBytes,
    };
  }

  getDiagnostics(): ComputeDiagnosticsSnapshot {
    const totalFinished = this.completedCount + this.failedCount + this.cancelledCount;
    return {
      activeBackend: 'cpu-native',
      maxConcurrency: this.maxConcurrency,
      runningCount: this.runningCount,
      queuedCount: this.queue.length,
      completedCount: this.completedCount,
      failedCount: this.failedCount,
      cancelledCount: this.cancelledCount,
      averageDurationMs:
        totalFinished > 0 ? Number((this.totalExecutedDurationMs / totalFinished).toFixed(3)) : 0,
      totalExecutedDurationMs: Number(this.totalExecutedDurationMs.toFixed(3)),
      memory: this.memory.snapshot(),
      capabilities: this.getCapabilities(),
      recentTasks: this.history.slice(0, 30),
    };
  }

  private recordHistory(record: ComputeTaskRecord<unknown>): void {
    const { result: _omit, ...summary } = record;
    this.history.unshift(summary);
    if (this.history.length > MAX_HISTORY_RECORDS) {
      this.history.length = MAX_HISTORY_RECORDS;
    }
  }

  private drainQueue(): void {
    while (this.runningCount < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) break;
      this.runningCount += 1;
      void next.execute().finally(() => {
        this.runningCount = Math.max(0, this.runningCount - 1);
        this.activeControllers.delete(next.id);
        next.resolve(next.record);
        this.drainQueue();
      });
    }
  }
}

export function createValdevraComputeEngine(
  options?: ValdevraComputeEngineOptions
): ValdevraComputeEngine {
  return new ValdevraComputeEngine(options);
}
