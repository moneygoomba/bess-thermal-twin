'use strict';
// Lightweight rendering/interaction smoke test; not a substitute for browser layout QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),app=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
const nodes=new Map(),queue=[];
class MockNode {
 constructor(tag){this.tagName=tag;this._id='';this._html='';this.children=[];this.handlers={};this._value='';this.textContent='';}
 set id(v){this._id=v;nodes.set(v,this)} get id(){return this._id}
 set value(v){this._value=String(v)}get value(){return this._value}
 set innerHTML(v){this._html=v}get innerHTML(){return this._html}
 append(...xs){this.children.push(...xs)}
 replaceChildren(...xs){this.children=xs}
 querySelector(){return new MockNode('query')}
 addEventListener(name,fn){this.handlers[name]=fn}
 click(){this.clicked=true}
 fire(name){this.handlers[name]?.({target:this,clientX:100})}
}
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){const n=new MockNode('element');n.id=id}
nodes.get('preset').value='desert';nodes.get('cooling').value='controlled';
const document={getElementById(id){if(!nodes.has(id))throw new Error('Missing DOM id '+id);return nodes.get(id)},createElement(tag){return new MockNode(tag)}};
const vmContext={Twin:require('./model.js'),document,requestAnimationFrame(fn){queue.push(fn);return queue.length},cancelAnimationFrame(){},setTimeout,Blob,URL};
vm.runInNewContext(app,vmContext);
assert.match(nodes.get('metrics').innerHTML,/34\.2/);
assert.match(nodes.get('metrics').innerHTML,/0\.878/);
assert.match(nodes.get('thermal').innerHTML,/<polyline/);
assert.match(nodes.get('power').innerHTML,/<polyline/);
assert.match(nodes.get('soc').innerHTML,/<polyline/);
assert.match(nodes.get('balance').innerHTML,/Maximum per-step numerical energy residual/);
assert.match(nodes.get('sensitivity').innerHTML,/Ambient/);
nodes.get('cooling').value='passive';nodes.get('cooling').fire('change');queue.shift()();assert.match(nodes.get('metrics').innerHTML,/38\.7/);
nodes.get('preset').value='idle';nodes.get('preset').fire('change');queue.shift()();assert.match(nodes.get('metrics').innerHTML,/0\.000/);
console.log('DOM smoke test: metric rendering, charts, sensitivity, model audit, cooling change and preset switching passed.');
