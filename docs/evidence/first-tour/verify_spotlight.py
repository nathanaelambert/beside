"""Live Expo Web acceptance film. Requires the same loopback services as verify.py.
Only framing and English captions are added; no game pixels, hand or spotlight are synthesized.
Uses three isolated English-language players. Join links and form entries are never filmed.
"""
import io, json, math, os, re, secrets, subprocess, time, uuid
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg
from playwright.sync_api import expect, sync_playwright
from verify import ORIGIN, OUT, request


TMP = Path(".expo/qa"); TMP.mkdir(parents=True, exist_ok=True)
W, H = 440, 700
FPS = 15
def email(): return uuid.uuid4().hex + "@example.invalid"
def verify_silent(ff, video):
    decoded = subprocess.run([ff,"-hide_banner","-i",str(video),"-f","null","-"], capture_output=True, text=True, check=True)
    streams = decoded.stderr.partition("Stream mapping:")[0]
    assert "Video: h264" in streams and "Audio:" not in streams, "Expected a video-only H.264 MP4"

def run():
    host = request("/auth/register", body={"name":"Alex","email":email(),"password":secrets.token_urlsafe(18)})
    token = host["token"]; base = request("/homebases",token)[0]
    garden = lambda: request("/homebases/"+base["id"]+"/garden",token)
    assert not garden()["oak"] and not garden()["firstTour"]["points"]
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = TMP/"spotlight-acceptance.mp4"
    fonts = [ImageFont.truetype("C:/Windows/Fonts/"+f,sz) for f,sz in [
        ("segoeuib.ttf",16),("georgia.ttf",27),("segoeui.ttf",18),("georgia.ttf",39),("segoeui.ttf",21)]]
    cmds = [ff,"-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","924x816","-r",str(FPS),"-i","-","-an","-c:v","libx264","-crf","17","-preset","veryfast","-pix_fmt","yuv420p","-movflags","+faststart",str(tmp)]
    with sync_playwright() as p:
        opts = {"headless":True,"args":["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling","--disable-renderer-backgrounding"]}
        if os.getenv("QA_CHROME"): opts["executable_path"]=os.environ["QA_CHROME"]
        browser=p.chromium.launch(**opts)
        def player(t=None):
            ctx=browser.new_context(locale="en-US",reduced_motion="no-preference",viewport={"width":W,"height":H})
            if t: ctx.add_init_script("if(location.origin==="+json.dumps(ORIGIN)+") localStorage.setItem('beside.session-token',"+json.dumps(t)+")")
            pg=ctx.new_page(); pg.set_default_timeout(20000);return pg
        a,b,c=player(token),player(),player()
        def btn(pg,name): return pg.get_by_test_id("tour-"+name)
        def target(pg): return btn(pg,"world-target")
        def check(pg,name): expect(btn(pg,name)).to_be_visible(timeout=45000)
        def tap(pg): target(pg).click(timeout=10000)
        def join(pg,link,name):
            pg.goto(link);pg.get_by_test_id("guest-join-name").fill(name);pg.get_by_test_id("guest-join-submit").click()
            check(pg,"inspect");expect(target(pg)).to_be_visible()
        origin=lambda pg:pg.evaluate("performance.timeOrigin")
        a.goto(ORIGIN+"/home");check(a,"plant"); expect(target(a)).to_be_visible()
        first=origin(a); events=[]; commits=[]
        def listen(response):
            if response.url.endswith("/events") and response.status==200: events.append(1)
        c.on("response",listen)
        c.on("request",lambda r:commits.append(r.method) if r.method not in ("GET","OPTIONS","HEAD") else None)
        output=subprocess.Popen(cmds,stdin=subprocess.PIPE)
        def clip(left,right,title,subtitle,note,body,seconds,action=None,at=2.6):
            print("FILM:",title,flush=True)
            start=time.monotonic(); written=0; clicked=False
            while written<round(seconds*FPS):
                elapsed=time.monotonic()-start
                if action and elapsed>=at and not clicked: clicked=True;action()
                frame=Image.new("RGB",(924,816),"#F7F3E9"); d=ImageDraw.Draw(frame)
                d.text((17,12),"BESIDE   /   FIELD NOTES",font=fonts[0],fill="#446347")
                d.text((908,12),"LIVE GAMEPLAY   •   ENGLISH",font=fonts[0],fill="#446347",anchor="ra")
                d.text((15,37),title,font=fonts[1],fill="#203B30")
                for ix,data in enumerate([left,right]):
                    x=15+ix*454
                    if data:
                        pg,name=data
                        raw=pg.screenshot(timeout=12000)
                        frame.paste(Image.open(io.BytesIO(raw)).convert("RGB"),(x,86))
                        d.rectangle((x,72,x+W-1,91),fill="#2F5140")
                        d.text((x+8,70),name,font=fonts[0],fill="#FAF6E6")
                    else:
                        d.rectangle((x,72,x+W-1,785),fill="#E4EADB")
                        d.text((x+28,302),subtitle,font=fonts[0],fill="#43634C")
                        d.multiline_text((x+26,344),note,font=fonts[3],fill="#234234",spacing=5)
                        d.multiline_text((x+28,466),body,font=fonts[4],fill="#365440",spacing=6)
                d.text((17,790),"Local playtest   /   Three independent browser sessions",font=fonts[0],fill="#526753")
                n=min(round(seconds*FPS)-written,max(0,math.floor((time.monotonic()-start)*FPS)-written))
                if n: output.stdin.write(frame.tobytes()*n);written+=n
            if action and not clicked: raise AssertionError("The recorded action did not run")
        try:
            expect(btn(a,"plant")).to_contain_text("Plant here")
            clip((a,"ALEX  /  ISLAND OWNER"),None,"01   Arriving solo","FIRST TOUCH","Plant the\nfirst oak.","One lit patch. One real tap.\nThe oak stays on the island.",5,lambda:tap(a),3.1)
            check(a,"invite");assert garden()["oak"]
            btn(a,"invite").click()
            tap(a)
            link=a.get_by_text(re.compile(r"^http://127\.0\.0\.1:8126/join/")).inner_text()
            assert link==ORIGIN+"/join/"+base["inviteCode"]
            join(b,link,"Jamie");a.get_by_role("button",name="Close",exact=True).click()
            clip((b,"JAMIE  /  INVITED VISITOR"),None,"02   Following an invitation","FIRST TOUCH","Look at the\nisland oak.","Exploring is free. Looking at\nthe oak does not earn points.",5,lambda:tap(b),3.2)
            expect(b.get_by_role("button",name="Close details")).to_be_visible()
            assert garden()["firstTour"]["points"]==0
            b.get_by_role("button",name="Close details").click()
            check(b,"account");btn(b,"account").click()
            b.get_by_test_id("upgrade-email").fill(email());b.get_by_test_id("upgrade-password").fill(secrets.token_urlsafe(18));b.get_by_test_id("upgrade-submit").click()
            check(a,"start");check(b,"start");second=origin(b)
            clip((a,"ALEX  /  ISLAND OWNER"),(b,"JAMIE  /  TEAMMATE"),"03   Starting the shared milestone","","","",4.5,lambda:tap(a),2.2)
            check(a,"visit");check(b,"visit")
            tap(a);expect(btn(b,"visit")).to_be_visible();expect(b.get_by_test_id("first-island-tour")).to_contain_text("1 of 2")
            expect(target(a)).to_have_count(0);assert garden()["firstTour"]["points"]==0
            join(c,link,"Riley");third=origin(c)
            expect(target(c)).to_be_visible();assert events, "Observer did not open SSE"
            writes_before=len(commits)
            clip((b,"JAMIE  /  FINAL TEAM VISIT"),(c,"RILEY  /  WATCHING LIVE"),"04   Jamie checks in. Riley’s guide clears over SSE.","","","",6.2,lambda:tap(b),3.1)
            check(b,"build");check(a,"build");check(c,"account")
            for pg in (a,b,c):expect(target(pg)).to_have_count(0)
            assert len(commits)==writes_before
            result=garden()["firstTour"]; assert result["visits"]==2 and result["points"]==10 and result["required"]==2
            assert first==origin(a) and second==origin(b) and third==origin(c)
            clip((a,"ALEX  /  ISLAND OWNER"),(b,"JAMIE  /  TEAMMATE"),"05   The island earns ten points and one cottage.","","","",3.5)
            print("PASS: real map taps, guest inspection is read-only, live 1/2 → 2/2, old targets removed on three screens; observer did not refresh or write.",flush=True)
        finally:
            output.stdin.close();assert output.wait()==0;browser.close()

        verify_silent(ff, tmp)
        tmp.replace(OUT/"Beside-first-touch-glove-EN-silent.mp4")
if __name__=="__main__":run()
