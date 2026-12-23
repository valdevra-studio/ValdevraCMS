import React from 'react';
import { getIcon, parseSvgElements, type IconRenderOptions } from './icons.ts';

export interface ValdevraIconProps extends IconRenderOptions {
  name: string;
}

function toReactSvgProps(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    const camel = k.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
    out[camel] = v;
  }
  return out;
}

/** Safe React component renderer for Valdevra Icons (zero dangerouslySetInnerHTML). */
export function ValdevraIcon({
  name,
  size = 18,
  color = 'currentColor',
  strokeWidth = 1.75,
  className,
  label,
}: ValdevraIconProps) {
  const icon = getIcon(name);
  if (!icon) return null;
  const nodes = parseSvgElements(icon.body);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={icon.viewBox ?? '0 0 24 24'}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {nodes.map((node, index) => {
        const Tag = node.tag;
        return <Tag key={index} {...toReactSvgProps(node.attrs)} />;
      })}
    </svg>
  );
}
