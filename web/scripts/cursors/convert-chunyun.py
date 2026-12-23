"""Convert the supplied Windows ACON/ANI and CUR files without executing installers.
Requires Pillow. Extracts original frame order, rates (1/60 s), hotspots and AND transparency.
Usage: python convert-chunyun.py <source-directory> <output-directory> <admin-preview-png>
"""
import argparse, json, struct, io
from pathlib import Path
from PIL import Image

SOURCES = {
 "default":"正常选择.ani", "pointer":"链接选择.ani", "text":"文本选择.ani",
 "help":"帮助选择.ani", "progress":"后台运行.ani", "wait":"忙.ani",
 "not-allowed":"不可用.ani", "move":"移动.ani", "ns-resize":"4调整大小.ani",
 "ew-resize":"3调整大小.ani", "nwse-resize":"1调整大小.ani", "nesw-resize":"2调整大小.ani",
 "crosshair":"精确选择.cur", "candidate":"候选.cur", "handwriting":"手写.ani",
}
def chunks(b,start,end):
    while start+8 <= end:
        name, n = struct.unpack_from("<4sI",b,start)
        finish=start+8+n
        if finish>end: raise ValueError("Truncated RIFF chunk")
        yield name,b[start+8:finish]
        start=finish+(n&1)
def cur_image(data):
    reserved,kind,count=struct.unpack_from("<HHH",data)
    if reserved or kind!=2 or count!=1: raise ValueError("Expected one CUR entry")
    w,h,_,_,hx,hy,size,offset=struct.unpack_from("<BBBBHHII",data,6)
    w=w or 256; h=h or 256
    payload=data[offset:offset+size]
    if len(payload)!=size: raise ValueError("Truncated cursor image")
    if payload.startswith(b"\x89PNG\r\n\x1a\n"):
        rgba=Image.open(io.BytesIO(payload)).convert("RGBA")
    else:
        header, dw, dh, planes, bpp, compression, _, _, _, used,_=struct.unpack_from("<IiiHHIIiiII",payload)
        if (dw,abs(dh)//2)!=(w,h) or compression!=0 or planes!=1: raise ValueError("Unsupported CUR DIB")
        rgba=Image.open(io.BytesIO(data)).convert("RGBA")
        if bpp==32: colors=0
        elif bpp<=8: colors=used or (1<<bpp)
        else: colors=0
        xor_stride=((w*bpp+31)//32)*4
        and_stride=((w+31)//32)*4
        start=header+colors*4
        mask_start=start+xor_stride*h
        mask=payload[mask_start:mask_start+and_stride*h]
        if len(mask)!=and_stride*h: raise ValueError("Missing DIB AND mask")
        raw_alpha=None
        if bpp==32:
            raw_alpha=[payload[start+y*xor_stride+x*4+3] for y in range(h) for x in range(w)]
            if not any(raw_alpha): raw_alpha=None
        alpha=[]
        for y in range(h):
            src_y=h-1-y if dh>0 else y
            for x in range(w):
                hidden=(mask[src_y*and_stride+x//8]>>(7-x%8))&1
                alpha.append(0 if hidden else (raw_alpha[src_y*w+x] if raw_alpha else 255))
        a=Image.new("L",(w,h)); a.putdata(alpha); rgba.putalpha(a)
    assert rgba.size==(w,h) and 0<=hx<w and 0<=hy<h
    return rgba,[hx,hy]
def load_cursor(file):
    b=file.read_bytes()
    if file.suffix.lower()==".cur": return [cur_image(b)],[0],[0]
    if b[:4]!=b"RIFF" or b[8:12]!=b"ACON": raise ValueError(str(file)+" is not ACON")
    info=None; seq=None; rate=None; frames=[]
    for name,data in chunks(b,12,min(len(b),8+struct.unpack_from("<I",b,4)[0])):
        if name==b"anih": info=struct.unpack_from("<9I",data)
        elif name==b"seq ": seq=list(struct.unpack_from("<%dI"%(len(data)//4),data))
        elif name==b"rate": rate=list(struct.unpack_from("<%dI"%(len(data)//4),data))
        elif name==b"LIST" and data[:4]==b"fram":
            frames += [cur_image(d) for k,d in chunks(data,4,len(data)) if k==b"icon"]
    if not info or len(frames)!=info[1]: raise ValueError("Frame count mismatch")
    seq=seq or list(range(len(frames)))
    rate=rate or [info[7]]*len(seq)
    assert len(seq)==info[2] and len(rate)==len(seq) and all(0<=i<len(frames) for i in seq)
    assert all(t>0 for t in rate)
    return frames,seq,rate
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("source",type=Path); parser.add_argument("output",type=Path); parser.add_argument("preview",type=Path)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True); args.preview.parent.mkdir(parents=True,exist_ok=True)
    states={}
    for name,filename in SOURCES.items():
        frames,seq,rate=load_cursor(args.source/filename)
        output=[]
        for i,(im,hotspot) in enumerate(frames):
            assert im.getchannel("A").getextrema()[0]==0, f"No transparent pixels: {filename}"
            fn=f"{name}-{i}.png"; im.save(args.output/fn,optimize=True)
            output.append({"file":fn,"hotspot":hotspot,"width":im.width,"height":im.height})
        states[name]={"source":filename,"frames":output,"sequence":seq,"delays":rate}
        if name=="default":
            apng=[frames[i][0] for i in seq]
            apng[0].save(args.preview,save_all=True,append_images=apng[1:],duration=[round(x*1000/60) for x in rate],loop=0,disposal=1,blend=0)
    manifest={"name":"小椿芸鼠标指针","version":1,"timebase":60,"states":states}
    (args.output/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Converted",len(states),"states,",sum(len(x["frames"]) for x in states.values()),"unique source frames,",sum(len(x["sequence"]) for x in states.values()),"animation steps.")
if __name__=="__main__":main()

