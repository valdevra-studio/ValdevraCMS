import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCommerceProManifest } from './manifest';
import { commerceProSettingsConfig, type CommerceProSettings } from './settings';
import {
  ProductBuyCardBlockEditor,
  createCommerceAfterSlot,
  createCommerceBeforeSlot,
  createCommerceController,
  createCommerceDashboardWidget,
  createCommerceHeaderSlot,
  createCommerceSidebarSlot,
  createProductBuyCardBlockRender,
  type CommerceController,
} from './components/CommerceComponents';

export { valdevraCommerceProManifest, commerceProSettingsConfig };

const activeControllers = new WeakMap<object, CommerceController>();

function resolveController(
  api: Parameters<NonNullable<Parameters<typeof defineValdevraPlugin<CommerceProSettings>>[0]['onActivate']>>[0],
  getSettings: () => CommerceProSettings
): CommerceController {
  let ctrl = activeControllers.get(api);
  if (!ctrl) {
    ctrl = createCommerceController(api, getSettings);
    activeControllers.set(api, ctrl);
  }
  return ctrl;
}

export const valdevraCommerceProPlugin = defineValdevraPlugin<CommerceProSettings>({
  manifest: valdevraCommerceProManifest,
  settings: commerceProSettingsConfig,
  onActivate: async (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    await controller.hydrate();
    const unbind = controller.bindWindowEvents();
    api.disposables.add(unbind);
    api.disposables.add(
      api.settings.watch(() => {
        controller.broadcastCartSummary();
      })
    );
  },
  blocks: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        type: 'product-buy-card',
        label: 'Product Buy Card',
        category: 'plugin',
        description: 'Inline direct-purchase product card with edition selector and live Add to Cart.',
        defaultData: {
          title: 'Collector Edition Release',
          sku: 'VDV-COLL01',
          price: '79.99',
          originalPrice: '99.99',
          variants: 'Standard Edition, Collector Edition, Pro Bundle',
          summary: 'Verified direct store release with instant cart checkout and warranty.',
          image: '',
        },
        EditorComponent: ProductBuyCardBlockEditor,
        RenderComponent: createProductBuyCardBlockRender(controller, ctx.getSettings),
      },
    ];
  },
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'frontend.header',
        priority: 8,
        Component: createCommerceHeaderSlot(controller, ctx.getSettings),
      },
      {
        slotName: 'frontend.beforeContent',
        priority: 12,
        Component: createCommerceBeforeSlot(controller, ctx.getSettings),
      },
      {
        slotName: 'frontend.afterContent',
        priority: 3,
        Component: createCommerceAfterSlot(controller, ctx.getSettings),
      },
      {
        slotName: 'frontend.sidebar',
        priority: 5,
        Component: createCommerceSidebarSlot(controller, ctx.getSettings),
      },
      {
        slotName: 'admin.dashboard.widgets',
        priority: 14,
        Component: createCommerceDashboardWidget(controller, ctx.getSettings),
      },
    ];
  },
  commands: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'commerce-open-bag',
        label: 'Commerce: Open Shopping Bag Drawer',
        shortcut: 'mod+shift+b',
        action: () => controller.openDrawer('bag'),
      },
      {
        id: 'commerce-clear-bag',
        label: 'Commerce: Clear Shopping Bag',
        action: () => {
          controller.clearCart();
          api.ui.notify({
            title: 'Shopping bag cleared',
            description: 'Removed all items from the storefront cart.',
            variant: 'default',
          });
        },
      },
    ];
  },
});

export default valdevraCommerceProPlugin;
