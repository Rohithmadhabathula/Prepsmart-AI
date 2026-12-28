const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const legacy = /design[\s_-]+thinking|\bdt\s+project\b|\bdt-(?:stage|tracker|step)|\b(?:empathize|ideate|ideation)\b|\bhow might we\b|\bstage\s+[1-5]:\s*(?:empathize|define|ideate|prototype|test)\b/i;
// Check the shipped default copy, including dynamically rendered examples and AI prompts.
// Do not filter or change user-authored content or ordinary engineering/communication vocabulary.
const runtime = fs.readdirSync(root).filter(name =>
  /\.(?:html|js|css|py)$/.test(name) && name !== 'update_document.py');
for (const name of [...runtime, 'AVATAR_SETUP.txt']) {
  const source = fs.readFileSync(path.join(root, name), 'utf8');
  assert(!legacy.test(source), `Legacy product wording in ${name}: ${source.match(legacy)?.[0]}`);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert(!/Academic project\.|Demo workspace|project workspace/i.test(html), 'Professional landing branding');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sampleSource = app.slice(app.indexOf('const SamplePPTDecks ='), app.indexOf('function selectPPTTheme('));
const elements = new Map();
const state = {};
const ctx = vm.createContext({
  AppState: state,
  document: { getElementById(id) { if (!elements.has(id)) elements.set(id, {}); return elements.get(id); } },
  renderCurrentSlide() {},
  showToast() {},
});
vm.runInContext(sampleSource + '\nloadSamplePPTTopic();', ctx);
assert.equal(state.currentDeck.slides.length, 8);
assert.equal(state.currentSlideIdx, 0);
assert.match(state.currentDeck.badge, /Illustrative sample/i);
assert.deepEqual(Array.from(state.currentDeck.slides.slice(0, 5), slide => slide.stage), [
  'CONTEXT & RESEARCH', 'CHALLENGE & OBJECTIVES', 'SOLUTION APPROACH', 'IMPLEMENTATION', 'EVALUATION'
]);
assert(!legacy.test(JSON.stringify(state.currentDeck)) && !legacy.test(elements.get('ppt-topic-input').value));
console.log(`PASS: ${runtime.length} runtime source files and 8-slide sample presentation use professional product language`);
