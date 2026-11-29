import {validateEnvironment} from '../app/lib/env-boundaries.ts';

const {errors,checks}=validateEnvironment(process.env);
for(const check of checks)console.log(`OK ${check}`);
if(errors.length){
  for(const error of errors)console.error(`FAIL ${error}`);
  process.exit(1);
}
console.log('Environment boundaries verified');
