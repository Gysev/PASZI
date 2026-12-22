import { test, expect, type Page, type Locator } from '@playwright/test';
import { totals, parseMoney } from './money';

type Product = {id:string, name:string, price:number};
const name = process.env.STUDENT_NAME || '';
const group = process.env.STUDENT_GROUP || '';
const api = '/api/v1';
const code = 'STUDENT10';
const button = (p:Page, title:string) => p.getByRole('button',{name:title,exact:true});
const link = (p:Page, path:string) => p.locator('a[href="'+path+'"]').first();
const money = async (el:Locator, value:number) =>
  expect.poll(async()=>parseMoney(await el.innerText())).toBe(value);

async function login(p:Page) {
  await p.goto('/');
  await p.getByLabel('ФИО').fill(name);
  await p.getByLabel('Группа').fill(group);
  await button(p,'Войти в магазин').click();
  await expect(p.locator('.product-card').first()).toBeVisible();
}

async function reset(p:Page) {
  await link(p,'/profile').click();
  await button(p,'Сбросить пространство').click();
  const done = p.waitForResponse(r=>r.url().endsWith('/workspace/reset') && r.request().method()==='POST');
  await button(p,'Да, сбросить пространство').click();
  expect((await done).ok()).toBeTruthy();
  await p.goto('/');
  await expect(p.locator('.product-card').first()).toBeVisible();
}

test.beforeEach(async ({page},info)=>{
  if(!name.trim() || !group.trim()) throw Error('Задайте STUDENT_NAME и STUDENT_GROUP');
  const changes = /^T0[3-6]/.test(info.title);
  if(changes && process.env.LAB5_RESET !== 'YES')
    throw Error('T03–T06 удаляют заказы и корзину. Сначала сохраните ЛР4 и разрешите сброс.');
  await login(page);
  if(changes) await reset(page);
});

// Данные берём из полного каталога до поиска. Никаких постоянных ID.
async function catalog(p:Page):Promise<Product[]> {
  const cards = p.locator('.product-card');
  await expect(cards.first()).toBeVisible();
  const products:Product[] = [];
  for(const card of await cards.all()) {
    const href = await card.locator('a[href^="/products/"]').first().getAttribute('href');
    const title = await card.getByRole('button').getAttribute('aria-label');
    if(!href || !title) throw Error('У карточки отсутствует ссылка или название');
    products.push({id:href.split('/').pop()!, name:title.replace(/^В корзину:\s*/, ''),
      price:parseMoney(await card.locator('.product-bottom').innerText())});
  }
  return products;
}
function find(items:Product[], pattern:RegExp) {
  const matched = items.filter(i=>pattern.test(i.name));
  expect(matched,'Выбор товара '+pattern).toHaveLength(1);
  return matched[0];
}


const organizer = async (p:Page) => find(await catalog(p), /^Органайзер$/i);

async function summary(p:Page, price:number, promo:boolean, stage:string) {
  const expected = totals(price,promo);
  const fields = p.locator('.totals dd');
  await expect(fields).toHaveCount(4);
  await expect(p.locator('.totals dt')).toHaveText(['Товары','Скидка','Доставка','Итого']);
  // Состояние после применения кода определяем по видимой скидке.
  await money(fields.nth(1),expected.discount);
  const [subtotal,discount,delivery,total]=(await fields.allInnerTexts()).map(parseMoney);
  const actual = {subtotal,discount,delivery,total};
  console.log(stage+' (коп.)', JSON.stringify({expected,actual,afterDiscount:subtotal-discount}));
  // Ошибка суммы остаётся падением, но не мешает проверить следующее состояние.
  expect.soft(actual,stage+' — расчёт в копейках').toEqual(expected);
  return actual;
}

async function line(p:Page,item:Product) {
  await expect(p.locator('.cart-item')).toHaveCount(1);
  const row=p.getByTestId('cart-item-'+item.id);
  await expect(row.getByRole('heading')).toHaveText(item.name);
  await expect(row.getByLabel('Количество: '+item.name)).toHaveValue('1');
  await money(row.locator('.muted'),item.price);
  await money(row.locator('strong'),item.price);
}

async function cart(p:Page,item:Product,promo:boolean,stage:string) {
  await line(p,item);
  await expect(button(p,'Удалить промокод')).toHaveCount(promo ? 1 : 0);
  return summary(p,item.price,promo,stage);
}

async function add(p:Page,item:Product) {
  const added=p.waitForResponse(r=>r.url().endsWith('/cart/items') && r.request().method()==='POST');
  await button(p,'В корзину: '+item.name).click();
  expect((await added).ok()).toBeTruthy();
  await link(p,'/cart').click();
  await line(p,item);
}

async function apply(p:Page) {
  await p.getByPlaceholder('Введите промокод').fill(code);
  const result=p.waitForResponse(r=>r.url().endsWith('/cart/promo') && r.request().method()==='POST');
  await button(p,'Применить').click();
  expect((await result).ok()).toBeTruthy();
  await expect(button(p,'Удалить промокод')).toBeVisible();
}

test('T01 Вход, профиль и возврат к форме после выхода',async({page:p})=>{
  await link(p,'/profile').click();
  const profile=p.locator('.profile');
  await expect(profile).toBeVisible();
  const text=await profile.innerText();
  expect(text.includes(name),'ФИО в профиле совпадает').toBe(true);
  expect(text.includes(group),'Группа в профиле совпадает').toBe(true);
  await button(p,'Выйти').click();
  await test.step('Проверить кнопку входа после выхода', async()=>{
    await expect(p.getByLabel('ФИО')).toBeEditable();
    await expect(p.getByLabel('Группа')).toBeEditable();
    await expect(p.getByRole('button',{name:/Войти/})).toHaveText('Войти в магазин');
  });
});

test('T02 Поиск по названию «Органайзер» и фрагменту «ганай»',async({page:p})=>{
  const all=await catalog(p);
  const full=find(all,/^Органайзер$/i).name;
  const queries=[full,'ганай'].map(q=>({
    q, ids:all.filter(i=>i.name.toLowerCase().includes(q.toLowerCase())).map(i=>i.id).sort()
  }));
  const readIds=()=>p.locator('.product-card').evaluateAll(cards=>cards.map(card=>
    card.querySelector('h3 a')?.getAttribute('href')?.split('/').pop() ?? '').sort());
  const results:string[][]=[];
  for(const {q,ids} of queries) {
    await test.step('Поиск «'+q+'»',async()=>{
      await p.getByPlaceholder('Найти товар').fill(q);
      const response=p.waitForResponse(r=>new URL(r.url()).pathname===api+'/products' && r.request().method()==='GET');
      await button(p,'Найти').click();
      const res=await response;
      expect(res.ok()).toBeTruthy();
      await res.finished();
      await expect.poll(readIds).toEqual(ids);
      results.push(await readIds());
      console.log(q,'ID',results.at(-1));
    });
  }
  expect(results[1]).toEqual(results[0]);
});

test('T03 Доставка до и после STUDENT10 для одного органайзера',async({page:p})=>{
  const item=await organizer(p);
  expect(item.price).toBe(300000);
  await add(p,item);
  const before=await test.step('До кода — товары на границе 3 000 ₽',()=>
    cart(p,item,false,'До кода'));
  const after=await test.step('После STUDENT10 — товары ниже порога',async()=>{
    await apply(p);
    return cart(p,item,true,'После STUDENT10');
  });
  console.log('Доставка до и после (коп.)',before.delivery,after.delivery);
  expect.soft([before.delivery,after.delivery],'Смена тарифа').toEqual([0,30000]);
  await test.step('Повторное открытие корзины',async()=>{
    await p.reload();
    expect(await cart(p,item,true,'Повторное открытие')).toEqual(after);
  });
});

async function historyIds(p:Page) {
  await link(p,'/orders').click();
  await expect(p.locator('.order-row').first().or(p.getByText('Заказов пока нет'))).toBeVisible();
  return (await p.locator('.order-row').evaluateAll(rows=>rows.map(r=>r.getAttribute('href')))).sort();
}

const recipient='Учебный покупатель';
const address='Москва, Учебная улица, дом 6';

test('T04 Пустой адрес при заполненном имени блокирует заказ',async({page:p})=>{
  const item=find(await catalog(p),/^Ручка$/i);
  await add(p,item);
  const initial=await cart(p,item,false,'До отказа');
  const ids=await historyIds(p);
  await link(p,'/cart').click();
  const field=p.getByLabel('Адрес доставки');
  await p.getByLabel('Имя получателя').fill(recipient);
  await expect(p.getByLabel('Имя получателя')).toHaveValue(recipient);
  await field.fill('');
  let posts=0;
  p.on('request',r=>{if(r.method()==='POST' && new URL(r.url()).pathname===api+'/orders') posts++});
  await button(p,'Оформить заказ').click();
  await expect(field).toBeFocused();
  expect(await field.evaluate((e:HTMLTextAreaElement)=>e.validity.valueMissing)).toBe(true);
  await p.reload();
  expect(await cart(p,item,false,'После отказа')).toEqual(initial);
  expect(await historyIds(p)).toEqual(ids);
  expect(posts,'Браузер блокирует отправку формы').toBe(0);
  console.log('Пустой адрес: valueMissing=true, POST /orders:',posts,'заказов:',ids.length);
});

async function purchase(p:Page) {
  const item=await organizer(p);
  await add(p,item);
  await apply(p);
  await cart(p,item,true,'Перед оформлением');
  await p.getByLabel('Имя получателя').fill(recipient);
  await p.getByLabel('Адрес доставки').fill(address);
  const created=p.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith('/orders'));
  await button(p,'Оформить заказ').click();
  const response=await created;
  expect(response.ok()).toBeTruthy();
  const {id}=await response.json();
  expect(id).toBeTruthy();
  const path='/orders/'+id;
  await expect(p).toHaveURL(url=>url.pathname===path);
  return {path,item};
}

async function details(p:Page,order:Awaited<ReturnType<typeof purchase>>) {
  await expect(p).toHaveURL(url=>url.pathname===order.path);
  const row=p.locator('.order-item');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(order.item.name);
  await expect(row.locator('p')).toContainText(/^1\s*шт\./);
  await money(row.locator('p'),order.item.price);
  await money(row.locator('strong').last(),order.item.price);
  await expect(p.locator('main')).toContainText(recipient);
  await expect(p.locator('main')).toContainText(address);
  return summary(p,order.item.price,true,'Карточка заказа');
}

async function empty(p:Page) {
  await link(p,'/cart').click();
  await expect(p.getByText('В корзине пока пусто')).toBeVisible();
  await expect(p.locator('.cart-item')).toHaveCount(0);
}

test('T05 Покупка одного органайзера с STUDENT10 и очистка корзины',async({page:p})=>{
  const order=await purchase(p);
  await details(p,order);
  await empty(p);
});

test('T06 Новая корзина без кода и сохранённый заказ со скидкой',async({page:p})=>{
  const order=await purchase(p);
  const saved=await details(p,order);
  await empty(p);
  await p.goto('/');
  const item=await organizer(p);
  expect(item).toEqual(order.item);
  await add(p,item);
  const fresh=await cart(p,item,false,'Новая корзина без кода');
  expect(await historyIds(p)).toEqual([order.path]);
  const row=p.locator('.order-row[href="'+order.path+'"]');
  await money(row.locator('strong'),saved.total);
  await row.click();
  const reopened=await details(p,order);
  expect(reopened,'Заказ по ID текущего запуска не изменился').toEqual(saved);
  console.log('Сравнение (коп.)',JSON.stringify({fresh,reopened}));
  expect.soft(fresh.total,'Итоги с кодом и без него должны совпасть').toBe(reopened.total);
});


