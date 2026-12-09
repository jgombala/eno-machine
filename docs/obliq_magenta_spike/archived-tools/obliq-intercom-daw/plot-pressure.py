import base64,json,os,subprocess,sys
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np
from scipy.ndimage import zoom

from importlib import import_module
metrics=import_module("measure-pressure")
palette=np.array([[16,27,36],[36,98,118],[82,169,156],[231,161,101],[255,240,196]])
def color(v):
    return np.stack([np.interp(v,np.linspace(0,255,5),channel) for channel in palette.T],axis=-1).astype(np.uint8)

before,after,output=map(Path,sys.argv[1:])
source=metrics.source
height,width=495,1395
panel_w,panel_h=619,306
top=119
canvas=np.empty((height,width,3),np.uint8)
canvas[:]=[11,21,24]
labels=[]
def label(x,y,size,content,shade="dfebe8"):
    labels.append((x,y,size,content,shade))
label(46,28,30,"Telemetry / Fault Pressure")
label(47,69,16,"Log-mel spectrograms  ·  Matched loudness  ·  Identical level, time and frequency scales","aabdbd")
outputs=subprocess.run(["node",str(Path(__file__).with_suffix(".mjs")),str(before),str(after)],check=True,text=True,capture_output=True).stdout.splitlines()
def hz_position(hz):
    mel=lambda x: 2595*np.log10(1+x/700)
    return round((1-(mel(hz)-mel(32))/(mel(16000)-mel(32)))*(panel_h-1))
for x,title,line in zip((55,724),("Dusso Labs  /  Telemetry","Obliq  /  Fault Pressure"),outputs):
    data=json.loads(line)
    pixels=np.frombuffer(base64.b64decode(data["pixels"]),np.uint8).reshape(data["height"],data["width"])
    plane=color(zoom(pixels,(panel_h/pixels.shape[0],panel_w/pixels.shape[1]),order=0))
    for hz in (16000,8000,4000,2000,1000,400,32):
        row=hz_position(hz)
        plane[row]=.84*plane[row]+.16*np.array([215,233,228])
        label(x-42,top+row-7,12,f"{hz//1000}k" if hz>=1000 else str(hz),"aabdbd")
    for time in (0,3,6,9,12,14.4):
        col=round(time/14.4*(panel_w-1))
        plane[:,col]=.84*plane[:,col]+.16*np.array([215,233,228])
        label(x+col-5,top+panel_h+9,12,f"{time:g}s","aabdbd")
    label(x,95,17,title)
    canvas[top:top+panel_h,x:x+panel_w]=plane
label(55,466,12,"32 Hz–16 kHz","aabdbd")
canvas[465:475,1028:1254]=color(np.linspace(0,255,226))[None,:,:]
label(967,464,12,"−84 dBFS","aabdbd")
label(1265,464,12,"−18 dBFS","aabdbd")
with TemporaryDirectory(dir=Path(__file__).parent) as temp:
    filters=[]
    for index,(x,y,size,content,shade) in enumerate(labels):
        target=Path(temp).resolve()/str(index)
        target.write_text(content)
        filters.append(f"drawtext=font=Arial:textfile='{target}':expansion=none:fontcolor=0x{shade}:fontsize={size}:x={x}:y={y}")
    subprocess.run(["ffmpeg","-nostdin","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{width}x{height}",
        "-i","pipe:0","-vf",",".join(filters),"-frames:v","1","-y",str(output)],
        input=canvas.tobytes(),check=True,env={**os.environ,"XDG_CACHE_HOME":temp})
