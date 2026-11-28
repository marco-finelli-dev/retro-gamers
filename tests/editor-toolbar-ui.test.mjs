import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const source=await readFile(new URL('../src/components/editorial/editor-toolbar-ui.ts',import.meta.url),'utf8');
const {code}=await transform(source,{loader:'ts',format:'esm'});
const {getToolbarStyle,getDecoratorPressed,getMenuFocusIndex}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

test('toolbar follows every supported style and does not mislabel a mixed selection as normal',()=>{
  for(const style of ['normal','h2','h3','blockquote'])assert.equal(getToolbarStyle(style,1),style);
  assert.equal(getToolbarStyle(undefined,0),'normal');
  assert.equal(getToolbarStyle(undefined,2),'mixed');
});
test('decorator presentation distinguishes mixed spans, full marks and the collapsed caret',()=>{
  const spans=[{node:{marks:['strong']}},{node:{marks:[]}}];
  assert.equal(getDecoratorPressed(false,true,spans,'strong'),'mixed');
  assert.equal(getDecoratorPressed(false,true,spans,'em'),false);
  assert.equal(getDecoratorPressed(true,true,spans,'strong'),true);
  assert.equal(getDecoratorPressed(false,false,spans,'strong'),false);
  assert.equal(getDecoratorPressed(true,false,[], 'em'),true);
});
test('keyboard menu navigation wraps and supports Home/End without taking editing keys',()=>{
  assert.equal(getMenuFocusIndex('ArrowDown',2,3),0);
  assert.equal(getMenuFocusIndex('ArrowUp',0,3),2);
  assert.equal(getMenuFocusIndex('Home',2,3),0);
  assert.equal(getMenuFocusIndex('End',0,3),2);
  assert.equal(getMenuFocusIndex('Tab',0,3),-1);
  assert.equal(getMenuFocusIndex('ArrowDown',0,0),-1);
});
