import {registeredToolAdapters} from './fixtures/tool-adapters.mjs';
import {runToolContract} from './fixtures/tool-contract.mjs';

for(const adapter of registeredToolAdapters())await runToolContract(adapter);
