import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';
import {runToolContract} from './fixtures/tool-contract.mjs';

for(const adapter of registeredToolAdapters()){
  if(adapter.contractSuite)await import('./'+adapter.contractSuite+'.mjs');else await runToolContract(adapter);
}
