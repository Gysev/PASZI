import {defineConfig, devices} from '@playwright/test';
const run = process.env.RUN_ID || 'local';
if (!/^[a-zA-Z0-9_-]+$/.test(run)) throw Error('Недопустимый RUN_ID');
export default defineConfig({
  testDir:'tests', fullyParallel:false, workers:1, retries:0,
  outputDir:'results/'+run+'/files',
  reporter:[['list'], ['html',{open:'never',outputFolder:'results/'+run+'/html'}]],
  use:{baseURL:'https://testing.mtuci.tech',trace:'retain-on-failure',
       video:'retain-on-failure',screenshot:'only-on-failure'},
  projects:[{name:'chromium',use:devices['Desktop Chrome']}]
});
