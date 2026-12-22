"""Run via node tests/browser.js with the emulator. Uses isolated browser storage and blocks outbound requests."""
import os
from pathlib import Path
from secrets import token_hex
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:5194'
shots = Path('node_modules/.kings-check')
shots.mkdir(exist_ok=True)

def check(p, name):
    p.evaluate('document.fonts.ready')
    p.wait_for_timeout(150)
    p.screenshot(path=shots / f'{name}-{p.viewport_size["width"]}.png')
    assert p.locator('body').inner_text().strip()
    issues = p.evaluate("""() => [...document.querySelectorAll('body,main,button,select,article,nav,h1,h2,p,dialog,table,td,span,section,label')]
    .filter(x => x.clientWidth && (x.scrollWidth > x.clientWidth+2 ||
      (['hidden','clip'].includes(getComputedStyle(x).overflowY) && x.scrollHeight>x.clientHeight+3)))
    .map(x=>[x.className,x.innerText.slice(0,40)])""")
    print(name, issues, flush=True)
    assert not issues

def run(browser,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
    context.set_default_timeout(10500)
    context.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/','http://127.0.0.1:8181/')) else route.fulfill(body=''))
    errors=[]
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    p=context.new_page()
    def click(label):
        p.get_by_text(label,exact=True).first.click()
    def field(name,value):
        p.locator(f'[name="{name}"]').fill(value)
    def close():
        p.locator('dialog .icon').click()
    p.on("dialog",lambda d:(print("Dialog",d.message),d.dismiss()))
    p.goto(base)
    p.locator('h1').wait_for()
    check(p,'hero')
    p.goto(base+'/admin')
    p.locator('[name=user]').wait_for()
    check(p,'login')
    def login(role):
        field('user',role)
        field('password',os.environ[role.upper()+'_PASSWORD'])
        click('Ingresar al panel')
        p.locator('.stats').wait_for()
    login('owner')
    check(p,'inicio')
    click('Configuración')
    p.get_by_label('Editar Cristóbal').click()
    field('rate','50')
    click('Guardar')
    p.locator('dialog').wait_for(state='detached')
    click('Productos')
    click('Añadir producto')
    product=token_hex(4)
    for key,val in {'name':product,'price':'10','stock':'3','minimum':'2'}.items():field(key,val)
    click('Guardar')
    p.locator('dialog').wait_for(state='detached')
    check(p,'configuracion')
    click('Auditoría')
    p.get_by_text('Historial de actividad').wait_for()
    check(p,'audit')
    click('Resumen')
    p.get_by_text('Añadir cliente').wait_for()
    customer=token_hex(4)
    web=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
    web.context.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/','http://127.0.0.1:8181/')) else route.fulfill(body=''))
    web.goto(base)
    web.locator('.booking .choice').first.click()
    web.get_by_text('Elegir horario').click()
    web.get_by_text('Mañana',exact=True).click()
    web.locator('.slots button:enabled').first.click()
    web.get_by_placeholder('Nombre y apellido').fill(customer)
    web.get_by_label('WhatsApp',exact=True).fill('900000000')
    with web.expect_popup() as popup:
        web.get_by_text('Confirmar y abrir WhatsApp').click()
    expect(web.get_by_text('Reserva registrada',exact=False)).to_be_visible(timeout=10000)
    popup.value.wait_for_url('https://wa.me/51995239291**')
    expect(p.get_by_text(customer,exact=True)).to_be_visible(timeout=10000)
    web.context.close()
    check(p,'reserva')
    click('Salir')
    login('manager')
    assert not p.get_by_text('Configuración').count()
    assert not p.get_by_text('Cancelar',exact=True).count()
    p.reload()
    p.locator('.stats').wait_for()
    click('Añadir cliente')
    field('name',token_hex(4))
    click('Añadir a la cola')
    p.locator('dialog').wait_for(state='detached')
    click('Pasar a silla')
    click('Finalizar y cobrar')
    p.locator('dialog .btn').click()
    p.locator('.ticket').wait_for()
    assert not p.get_by_text('Anular venta').count()
    check(p,'ticket')
    p.emulate_media(media='print')
    assert 300<p.locator('.ticket').bounding_box()['width']<304
    p.pdf(path=shots/f'ticket-{width}.pdf',width='80mm',height='180mm',print_background=True)
    p.emulate_media(media='screen')
    close()
    p.locator('.title select').select_option('0')
    click('Caja')
    field('quantity','2')
    click('Registrar ingreso')
    p.get_by_text('Ingreso registrado',exact=False).wait_for()
    p.get_by_placeholder('0.00',exact=True).fill('10')
    click('Registrar cierre de caja')
    p.get_by_text('Cierre registrado',exact=False).wait_for()
    check(p,'caja')
    click('Tickets / Ventas')
    p.get_by_text('Tickets internos').wait_for()
    check(p,'ventas')
    assert not errors,errors
    context.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='chrome')
    for width,height in [(390,844),(1366,768)]:run(browser,width,height)
    browser.close()
