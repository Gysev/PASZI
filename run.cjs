// Локальный запуск. Секреты остаются только в окружении дочернего процесса.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const pw = 'node_modules/@playwright/test/cli.js';
function run(cmd,args) {
  const r=spawnSync(cmd,args,{stdio:'inherit'});
  if(r.error || r.status!==0) throw Error(cmd+' — команда не выполнена, код '+r.status);
}
function setup() {
  if (Number(process.versions.node.split('.')[0]) < 20) throw Error('Установите Node.js 24 LTS.');
  if (process.platform !== 'win32') run('npm',['ci']);
  else if (spawnSync('where.exe',['npm.cmd']).status===0) run('cmd.exe',['/d','/c','npm.cmd ci']);
  else {
    console.log('В PATH нет npm. Загрузка npm 11.6.2 в .tools с проверкой SHA-256.');
    fs.mkdirSync('.tools',{recursive:true});
    const tar='.tools/npm.tgz';
    if (!fs.existsSync(tar)) run('curl.exe',['-fLsS','--retry','2','https://registry.npmjs.org/npm/-/npm-11.6.2.tgz','-o',tar]);
    const sha=createHash('sha256').update(fs.readFileSync(tar)).digest('hex');
    if(sha!=='585f95094ee5cb2788ee11d90f2a518a7c9ef6e083fa141d0b63ca3383675a20')
      throw Error('Не совпала сумма SHA-256. Удалите .tools/npm.tgz и повторите.');
    run('tar.exe',['-xf',tar,'-C','.tools']);
    run(process.execPath,['.tools/package/bin/npm-cli.js','ci','--no-fund','--no-audit']);
  }
  run(process.execPath,[pw,'install','chromium','--only-shell']);
}
async function main(){
  setup();
  if (process.argv[2]==='--list') return run(process.execPath,[pw,'test','--list']);
  const rl=createInterface({input:stdin,output:stdout});
  try {
    const name=(await rl.question('ФИО, как в ЛР4: ')).trim();
    const group=(await rl.question('Группа: ')).trim();
    if (!name || !group) throw Error('Нужны ФИО и группа.');
    const test=(await rl.question('Номер теста 1–6 или Enter для всего набора: ')).trim();
    if(test && !/^[1-6]$/.test(test)) throw Error('Неверный номер теста.');
    if (!test || Number(test)>=3) {
      console.log('Сброс удалит корзину и заказы выбранного пространства. Сохраните результаты ЛР4.');
      if ((await rl.question('Для сброса и запуска введите YES: ')).trim()!=='YES') {
        console.log('Отмена. Данные не изменены.');return;
      }
      process.env.LAB5_RESET='YES';
    }
    process.env.STUDENT_NAME=name;
    process.env.STUDENT_GROUP=group;
    process.env.RUN_ID='local';
    rl.close();
    const args=[pw,'test','--project=chromium'];
    if(test) args.push('-g','T0'+test);
    const result=spawnSync(process.execPath,args,{stdio:'inherit'});
    if (result.error) throw result.error;
    console.log('HTML-отчёт: '+(require('./package.json').name==='testing-lab5'?'results/local/html':'playwright-report')+'/index.html');
    process.exitCode=result.status??1;
  } finally {rl.close()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
