import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source = readFileSync('public/app.js','utf8');
function harness(clipboard){
 const callback = new Map();
 const target = {textContent:'Line one\n\nLine two, with punctuation.'};
 const result = {textContent:''};
 const button = {
  hidden:true,
  dataset:{copyPrompt:'test-prompt'},
  addEventListener(type, fn){callback.set(type, fn);},
 };
 const noop = {addEventListener(){}};
 const document = {
  querySelector(){return null;},
  querySelectorAll(selector){return selector==='[data-copy-prompt]'?[button]:[];},
  getElementById(id){return id==='test-prompt'?target:id==='test-prompt-status'?result:noop;},
 };
 const window = {};
 vm.runInNewContext(source, {document,window,navigator:{clipboard},location:{hostname:'agready.ai'}});
 return {button,callback,target,result,window};
}
test('explicit click copies only its exact prompt and announces success after clipboard write', async()=>{
 const writes = [];
 const h = harness({async writeText(text){writes.push(text);}});
 assert.equal(h.button.hidden,false);
 assert.deepEqual(writes,[]);
 await h.callback.get('click')();
 assert.deepEqual(writes,[h.target.textContent]);
 assert.equal(h.result.textContent,'Copied.');
 assert.equal(h.window.gtag,undefined);
});
test('denied clipboard access explains how to copy manually',async()=>{
 const h = harness({async writeText(){throw new Error('NotAllowedError');}});
 await h.callback.get('click')();
 assert.match(h.result.textContent,/select and copy the prompt below/i);
 assert.ok(h.target.textContent);
});
test('unsupported clipboard keeps the button hidden and leaves the prompt accessible',()=>{
 const h = harness(undefined);
 assert.equal(h.button.hidden,true);
 assert.ok(!h.callback.has('click'));
 assert.ok(h.target.textContent);
});
