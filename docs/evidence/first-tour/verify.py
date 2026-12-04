"""Record actual Expo Web frames from two isolated browsers using the local API/DB.
Only loopback. No mocked responses, simulated UI, or pre-earned rewards.
The second pane stays covered until there is a real island view; never record auth inputs or invite codes.
"""
from pathlib import Path
from urllib.request import Request,urlopen
import io,json,secrets,uuid,time,subprocess,os,sys,math
from PIL import Image,ImageDraw,ImageFont
import imageio_ffmpeg
from playwright.sync_api import sync_playwright,expect

ORIGIN="http://127.0.0.1:" + str(int(os.getenv("BESIDE_QA_WEB_PORT", "8126")))
API="http://127.0.0.1:" + str(int(os.getenv("BESIDE_QA_API_PORT", "3118"))) + "/api/v1"
OUT=Path(__file__).resolve().parent
def request(path,token=None,body=None,method=None):
    headers={"Content-Type":"application/json"}
    if token:headers["Authorization"]="Bearer "+token
    req=Request(API+path,data=json.dumps(body).encode() if body is not None else None,headers=headers,method=method)
    with urlopen(req,timeout=15) as r:return json.load(r)
def run():
    email=lambda:uuid.uuid4().hex+"@example.invalid"
    host=request("/auth/register",body={"name":"Leo","email":email(),"password":secrets.token_urlsafe(18)})
    token=host["token"]; island=request("/homebases",token)[0]; uri="/homebases/"+island["id"]+"/garden"
    garden=lambda:request(uri,token)
    assert garden()["firstTour"]["points"]==0
    W,H=440,680; fps=8
    out=OUT/"Beside-tour-en-el-juego.mp4"
    tmp=Path(".expo/qa");tmp.mkdir(parents=True,exist_ok=True)
    ff=imageio_ffmpeg.get_ffmpeg_exe()
    cmd=[ff,"-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","904x812","-r",str(fps),"-i","-","-an","-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",str(tmp/"tour-capture.mp4")]
    with sync_playwright() as p:
        options={"headless":True,"args":["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling","--disable-renderer-backgrounding"]}
        if os.getenv("QA_CHROME"):options["executable_path"]=os.environ["QA_CHROME"]
        browser=p.chromium.launch(**options)
        h=browser.new_context(locale="es-ES",viewport={"width":W,"height":H});g=browser.new_context(locale="es-ES",viewport={"width":W,"height":H})
        h.add_init_script("if(location.origin==="+json.dumps(ORIGIN)+") localStorage.setItem('beside.session-token',"+json.dumps(token)+")")
        a=h.new_page(); b=g.new_page(); pages=[a,b]
        a.goto(ORIGIN+"/home")
        for pg in pages:pg.set_default_timeout(22000)
        frame=ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf",23)
        small=ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf",19)
        title=ImageFont.truetype("C:/Windows/Fonts/georgia.ttf",26)
        def control(pg,name):return pg.get_by_test_id("tour-"+name)
        def shown(pg,name):expect(control(pg,name)).to_be_visible(timeout=45000)
        shown(a,"plant")
        started=a.evaluate("performance.timeOrigin")
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        def clip(caption,sec,b_on=False):
            print("CAPTURE",caption,flush=True)
            last=time.monotonic();end=last+sec;carry=0.
            while time.monotonic()<end:
                im=Image.new("RGB",(904,812),"#f7f3e8");d=ImageDraw.Draw(im)
                d.text((12,8),"beside  /  Primer hito en equipo",font=title,fill="#294a3c")
                d.text((658,13),"PARTIDA LOCAL EN VIVO",font=small,fill="#425b4d")
                for i,pg in enumerate(pages):
                    x=8+i*448;d.text((x+6,50),["LEO  ·  ANFITRIÓN","DANI  ·  AMIGO"][i],font=small,fill="#375943")
                    if i and not b_on:
                        d.rounded_rectangle((x,82,x+W-1,82+H-1),14,fill="#e6ebde")
                        d.text((x+W/2,82+H/2),"Dani aún no está en la isla",font=small,fill="#526957",anchor="mm")
                    else:
                        masks=[pg.get_by_label("Island invite QR code",exact=True),pg.get_by_text(__import__("re").compile(r"^http://127\.0\.0\.1:\d+/join/")),pg.locator("input")]
                        raw=pg.screenshot(mask=masks,mask_color="#536e60",timeout=12000)
                        im.paste(Image.open(io.BytesIO(raw)).convert("RGB"),(x,82))
                d.text((452,785),caption,font=frame,fill="#254634",anchor="mm")
                now=time.monotonic();carry+=(now-last)*fps;last=now;n=max(0,int(carry));carry-=n
                if n:proc.stdin.write(im.tobytes()*n)
        try:
            clip("Una isla nueva. Leo planta el primer roble.",2.6)
            control(a,"plant").click();shown(a,"invite");assert garden()["oak"]
            clip("El roble queda plantado en la isla.",2.0)
            control(a,"invite").click()
            control(a,"world-target").click()
            link=a.get_by_text(__import__("re").compile(r"^http://127\.0\.0\.1:8126/join/")).inner_text()
            assert link==ORIGIN+"/join/"+island["inviteCode"]
            clip("Leo abre la invitación. El código se oculta en la grabación.",2.2)
            b.goto(link);b.get_by_test_id("guest-join-name").fill("Dani");b.get_by_test_id("guest-join-submit").click()
            shown(b,"inspect");control(b,"inspect").click();b.get_by_role("button",name="Close details").click()
            shown(b,"account")
            a.get_by_role("button",name="Close",exact=True).click()
            shown(a,"invite");assert garden()["firstTour"]["eligible"]==1
            clip("Dani llega de visita. La isla todavía tiene 0 puntos.",2.8,True)
            control(b,"account").click()
            b.get_by_test_id("upgrade-email").fill(email());b.get_by_test_id("upgrade-password").fill(secrets.token_urlsafe(18))
            b.get_by_test_id("upgrade-submit").click()
            shown(a,"start");shown(b,"start")
            bstart=b.evaluate("performance.timeOrigin")
            clip("Dani ya es miembro. Leo puede crear el hito.",2.8,True)
            control(a,"start").click();shown(a,"visit");shown(b,"visit")
            pre=garden()["firstTour"];assert pre["required"]==2 and pre["points"]==0
            clip("Un hito real con dos participantes: «Visiten el roble».",2.3,True)
            control(a,"visit").click()
            expect(b.get_by_test_id("first-island-tour")).to_contain_text("1 de 2")
            assert garden()["firstTour"]["visits"]==1 and garden()["firstTour"]["points"]==0
            assert not garden()["unplacedRewards"]
            clip("Leo marca su visita. Dani ve 1 de 2 sin recargar.",3.8,True)
            control(b,"visit").click();shown(a,"build");shown(b,"build")
            snap=garden();assert snap["firstTour"]["visits"]==2 and snap["firstTour"]["points"]==10
            assert len([r for r in snap["unplacedRewards"] if r["id"]==pre["rewardId"]])==1
            clip("Dani completa el hito: +10 puntos y una casa para la isla.",3.8,True)
            control(a,"build").click()
            for pg in pages:expect(pg.get_by_test_id("first-island-tour")).to_contain_text("Su primera casa")
            snap=garden();assert len([r for r in snap["rewards"] if r["rewardId"]==pre["rewardId"]])==1
            clip("Leo construye. Los dos ven la misma obra.",3,True)
            ready=snap["rewards"][0].get("buildReadyAt")
            if ready:
                from datetime import datetime,timezone
                delay=(datetime.fromisoformat(ready.replace("Z","+00:00"))-datetime.now(timezone.utc)).total_seconds()
                if delay>0:time.sleep(delay+.5)
            clip("Una casa compartida. Los 10 puntos siguen en la isla.",3.3,True)
            assert a.evaluate("performance.timeOrigin")==started and b.evaluate("performance.timeOrigin")==bstart
            # Recovery and idempotency, outside the recording.
            again=request(uri+"/first-tour",token,method="PUT");assert again["firstTour"]["milestoneId"]==pre["milestoneId"]
            retry=request("/logs",token,{"milestoneId":pre["milestoneId"],"isSuccess":True,"title":"Visited our island oak","durationMinutes":0,"origin":"manual","externalKey":"first-tour:"+pre["milestoneId"]})
            assert retry["duplicate"] and garden()["firstTour"]["points"]==10
            a.reload();expect(a.get_by_test_id("first-island-tour")).to_contain_text("Su primera casa",timeout=45000)
            print("PASS: guest != participant; real milestone; 0/1/2 live; one reward; ten points; build, reload and retries.",flush=True)
        except BaseException:
            for i,pg in enumerate(pages):
                try:print("Visible controls",i,pg.locator("[data-testid]").evaluate_all("(els)=>els.map(e=>e.dataset.testid).filter(x=>x?.includes('tour')||x?.includes('error')||x?.includes('upgrade'))"),flush=True)
                except Exception:pass
            raise
        finally:
            proc.stdin.close(); assert proc.wait()==0;browser.close()
        (tmp/"tour-capture.mp4").replace(out)
if __name__=="__main__":run()
