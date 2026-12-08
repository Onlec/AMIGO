// Shared release gate for every tool; each suite runs with isolated local data.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';
const suites=['access-explanation-browser','tool-contract-browser',...new Set(registeredToolAdapters().flatMap(adapter=>adapter.regressions.filter(name=>name!==adapter.contractSuite))),
  'anonymous-browser','inline-validation-browser','tool-style-consistency-browser','draft-recovery-browser','segment-resize-browser','segment-sequence-browser'];
for(const name of suites){
  const result=spawnSync(process.execPath,['tests/'+name+'.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:process.env,stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Tool release check failed: '+name+' (exit '+result.status+')');
}
console.log('PASS: shared tool release checks.');
