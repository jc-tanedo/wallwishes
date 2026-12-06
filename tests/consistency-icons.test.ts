import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HelpCircle, Sun } from 'lucide-react';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

function collectTopLevelLayerOrder(root: postcss.Root): string[] {
  const order: string[] = [];
  for (const node of root.nodes) {
    if (node.type === 'atrule' && node.name === 'layer') {
      for (const part of node.params.split(',')) {
        const name = part.trim();
        if (name && !order.includes(name)) {
          order.push(name);
        }
      }
    }
  }
  return order;
}

describe('Icon rendering and CSS layer precedence', () => {
  it('renders Lucide HelpCircle and Sun SVGs with stroke geometry and fill="none"', () => {
    for (const IconComponent of [HelpCircle, Sun]) {
      const markup = renderToStaticMarkup(
        React.createElement(IconComponent, { className: 'h-5 w-5' })
      );
      assert.match(markup, /^<svg\b/);
      assert.match(markup, /\bclass="[^"]*\blucide\b[^"]*"/);
      assert.match(markup, /\bfill="none"/);
      assert.match(markup, /\bstroke="currentColor"/);
      assert.match(markup, /<circle\b/);
    }
  });

  it('keeps Lucide icons stroke-only inside @layer components after @layer m3', async () => {
    const globalsPath = path.resolve(process.cwd(), 'src/app/globals.css');
    const css = fs.readFileSync(globalsPath, 'utf8');
    const result = await postcss([tailwindcss()]).process(css, { from: globalsPath });

    const layerOrder = collectTopLevelLayerOrder(result.root);
    const m3Idx = layerOrder.indexOf('m3');
    const componentsIdx = layerOrder.indexOf('components');
    const utilitiesIdx = layerOrder.indexOf('utilities');

    assert.notEqual(m3Idx, -1, 'Expected @layer m3 in compiled CSS');
    assert.notEqual(componentsIdx, -1, 'Expected @layer components in compiled CSS');
    assert.notEqual(utilitiesIdx, -1, 'Expected @layer utilities in compiled CSS');
    assert.ok(
      m3Idx < componentsIdx && componentsIdx < utilitiesIdx,
      `Expected layer order m3 < components < utilities, got: ${layerOrder.join(', ')}`
    );

    let foundM3SvgFillCurrentColor = false;
    let foundComponentsLucideFillNone = false;

    for (const node of result.root.nodes) {
      if (node.type !== 'atrule' || node.name !== 'layer') continue;
      const layerName = node.params.trim();

      if (layerName === 'm3') {
        node.walkRules((rule) => {
          const targetsSvg = rule.selectors.some((sel) => /\bsvg\b/i.test(sel));
          if (!targetsSvg) return;
          rule.walkDecls('fill', (decl) => {
            if (decl.value.trim().toLowerCase() === 'currentcolor') {
              foundM3SvgFillCurrentColor = true;
            }
          });
        });
      }

      if (layerName === 'components') {
        node.walkRules((rule) => {
          const targetsLucide = rule.selectors.some((sel) => sel.trim() === 'svg.lucide');
          const hasBareSvg = rule.selectors.some((sel) => sel.trim() === 'svg');
          if (!targetsLucide || hasBareSvg) return;
          rule.walkDecls('fill', (decl) => {
            if (decl.value.trim().toLowerCase() === 'none') {
              foundComponentsLucideFillNone = true;
            }
          });
        });
      }
    }

    assert.equal(
      foundM3SvgFillCurrentColor,
      true,
      'Expected @layer m3 to include an SVG fill: currentColor rule'
    );
    assert.equal(
      foundComponentsLucideFillNone,
      true,
      'Expected @layer components to include a svg.lucide { fill: none } rule'
    );
  });
});
