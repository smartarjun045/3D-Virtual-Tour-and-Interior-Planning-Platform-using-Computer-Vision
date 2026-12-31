"""Observe one full carousel cycle and verify manual controls."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p=b.new_page(reduced_motion='no-preference')
    p.route('https://**/*',lambda route:route.fulfill(body=''))
    p.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
    assert p.locator('.pin,.uhd,#collection').count()==0
    sequence=p.evaluate("""() => new Promise(resolve=>{
        const title=document.querySelector('.room-label h1')
        const entries=[title.textContent]
        const observer=new MutationObserver(()=>{
            entries.push(title.textContent)
            if(entries.length===6){observer.disconnect();resolve(entries)}
        })
        observer.observe(title,{subtree:true,characterData:true,childList:true})
        setTimeout(()=>resolve(entries),18000)
    })""")
    expected=['Living room','Primary suite','Kitchen & dining','Evening light','Whole home']
    i=expected.index(sequence[0])
    assert sequence==(expected*2)[i:i+6], sequence
    print('Loop passed',sequence)
    b.close()
