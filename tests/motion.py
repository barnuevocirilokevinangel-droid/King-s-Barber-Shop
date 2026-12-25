"""Check animated navigation and sample frame times on a local Chrome viewport."""
from statistics import median
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='chrome')
    for width,height in [(390,844),(1440,900)]:
        p=browser.new_page(viewport={'width':width,'height':height},reduced_motion='no-preference')
        p.set_default_timeout(8000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' or m.text.startswith('Warning:') else None)
        p.goto('http://127.0.0.1:5194/')
        p.locator('.hero').wait_for()
        p.evaluate('document.fonts.ready')
        expect(p.locator('h1')).to_have_css('opacity','1')
        if width==390:
            p.get_by_label('Menú').click()
        p.locator('nav a[href="#servicios"]').click()
        expect(p.locator('#servicios')).to_have_css('opacity','1')
        expect(p.locator('header')).to_have_class('glass')
        p.locator('.service button').first.click()
        expect(p.locator('#reservas')).to_have_css('opacity','1')
        expect(p.locator('.booking .options button')).to_have_count(8)
        p.locator('.booking .options button').last.click()
        p.get_by_text('Elegir horario').click()
        expect(p.locator('.slots button').first).to_be_visible()
        p.get_by_text('Volver',exact=True).click()
        expect(p.get_by_text('Elige tu barbero')).to_be_visible()
        p.get_by_text('Volver',exact=True).click()
        expect(p.get_by_text('Elige tu servicio')).to_be_visible()
        frames=p.evaluate("""async () => {
          const samples=[]
          const start=performance.now()
          document.getElementById('inicio').scrollIntoView()
          while(performance.now()-start<1200) samples.push(await new Promise(requestAnimationFrame))
          return samples.slice(1).map((t,i)=>t-samples[i])
        }""")
        print(width, 'median ms', round(median(frames),2), 'frames sampled',len(frames), flush=True)
        assert not errors, errors
        p.close()
    browser.close()
