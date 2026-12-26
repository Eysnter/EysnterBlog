"""Locally uploaded chat media: narrow type whitelist, bounded parsing, no external fetch."""
import io,re,struct,unicodedata,wave,json
from pathlib import PurePath
from dataclasses import dataclass
from PIL import Image,UnidentifiedImageError

MAX_MEDIA_BYTES=12*1024*1024
MAX_SMALL_BYTES=5*1024*1024
MAX_DURATION_MS=120000
MAX_IMAGE_PIXELS=16_000_000
ALLOWED_EXTENSIONS={"webp","wav","webm","mp4","m4a","txt","pdf"}

class MediaError(ValueError):pass

@dataclass
class Media:
    body:bytes
    mime:str
    extension:str
    width:int=0
    height:int=0
    duration_ms:int|None=None


def safe_name(raw,extension):
    value=unicodedata.normalize("NFC",str(raw or "")).replace("\\","/").split("/")[-1]
    value="".join(c for c in value if not unicodedata.category(c).startswith("C") and c not in '<>:"|?*')
    stem=value.rsplit(".",1)[0][:120].strip(" .") or "chat-attachment"
    return f"{stem}.{extension}"


def _dimensions(w,h):
    if not (1<=w<=1920 and 1<=h<=1080):raise MediaError("视频尺寸不得超过1920×1080")


def _duration(value):
    if value is None:return None
    if value<0 or value>MAX_DURATION_MS:raise MediaError("音视频最长120秒")
    return int(value)


def _image(raw,sticker):
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format not in {"JPEG","PNG","WEBP","GIF"}:raise MediaError("仅支持 JPEG、PNG、WebP、GIF 图片")
            if min(img.size)<1 or max(img.size)>4096 or img.width*img.height>MAX_IMAGE_PIXELS:raise MediaError("图片尺寸不得超过4096×4096")
            img.seek(0)
            img.thumbnail((512,512) if sticker else (2048,2048))
            rendered=img.convert("RGBA" if "A" in img.getbands() or "transparency" in img.info else "RGB")
            dest=io.BytesIO();rendered.save(dest,"WEBP",quality=82,method=4)
            return Media(dest.getvalue(),"image/webp","webp",*rendered.size)
    except MediaError:raise
    except (OSError,ValueError,UnidentifiedImageError,Image.DecompressionBombError) as exc:raise MediaError("无法读取有效图片") from exc


def _wav(raw):
    try:
        with wave.open(io.BytesIO(raw),"rb") as f:
            channels,width,rate,count=f.getnchannels(),f.getsampwidth(),f.getframerate(),f.getnframes()
            if channels not in (1,2) or width not in (1,2,3,4) or not 8000<=rate<=48000 or f.getcomptype()!="NONE":
                raise MediaError("仅支持常规PCM WAV")
            duration=_duration(count*1000/rate)
            data=f.readframes(count)
            if len(data)!=count*width*channels or not data:raise MediaError("无效WAV帧")
        out=io.BytesIO()
        with wave.open(out,"wb") as f:
            f.setnchannels(channels);f.setsampwidth(width);f.setframerate(rate);f.writeframes(data)
        return Media(out.getvalue(),"audio/wav","wav",duration_ms=duration)
    except MediaError:raise
    except (wave.Error,EOFError,OSError,ValueError) as exc:raise MediaError("无效WAV容器") from exc


# EBML: only WebM with validated metadata and supported tracks. Never decodes media.
def _vint(data,pos,limit,size):
    if pos>=limit or data[pos]==0:raise MediaError("无效WebM结构")
    first=data[pos];mask=0x80;n=1
    while not first&mask:
        mask>>=1;n+=1
    if n>(8 if size else 4) or pos+n>limit:raise MediaError("无效WebM结构")
    value=first&(mask-1) if size else first
    for x in data[pos+1:pos+n]:value=(value<<8)|x
    unknown=size and value==(1<<(7*n))-1
    return value,pos+n,unknown


def _ebml(data,start,end):
    pos=start;n=0
    while pos<end:
        n+=1
        if n>100000:raise MediaError("WebM结构过于复杂")
        ident,pos,_=_vint(data,pos,end,False);length,pos,unknown=_vint(data,pos,end,True)
        stop=end if unknown else pos+length
        if stop>end or stop<pos:raise MediaError("WebM长度错误")
        yield ident,pos,stop
        pos=stop


def _uint(data,a,b):
    if not 1<=b-a<=8:raise MediaError("无效WebM数值")
    return int.from_bytes(data[a:b],"big")


def _webm(raw,kind):
    top=list(_ebml(raw,0,len(raw)))
    if len(top)<2 or top[0][0]!=0x1A45DFA3:raise MediaError("无效WebM容器")
    header=list(_ebml(raw,top[0][1],top[0][2]))
    if not any(i==0x4282 and raw[a:b]==b"webm" for i,a,b in header):raise MediaError("仅支持WebM，不支持其他Matroska文件")
    segment=next(((a,b) for i,a,b in top if i==0x18538067),None)
    if not segment:raise MediaError("缺少WebM segment")
    tracks=[];duration=None;scale=1_000_000;max_time=0;clusters=[]
    for i,a,b in _ebml(raw,*segment):
        if i==0x1941A469:raise MediaError("含不支持的WebM嵌入附件")
        if i==0x1549A966:
            for key,x,y in _ebml(raw,a,b):
                if key==0x2AD7B1:scale=_uint(raw,x,y)
                if key==0x4489:
                    if y-x not in (4,8):raise MediaError("非法WebM时长")
                    duration=struct.unpack(">f" if y-x==4 else ">d",raw[x:y])[0]
        elif i==0x1654AE6B:
            for entry,x,y in _ebml(raw,a,b):
                if entry!=0xAE:continue
                track_type=None;codec=None;width=height=0
                for key,u,v in _ebml(raw,x,y):
                    if key==0x83:track_type=_uint(raw,u,v)
                    elif key==0x86:codec=raw[u:v]
                    elif key==0xE0:
                        for dim,m,n in _ebml(raw,u,v):
                            if dim==0xB0:width=_uint(raw,m,n)
                            if dim==0xBA:height=_uint(raw,m,n)
                if track_type==1 and codec in {b"V_VP8",b"V_VP9",b"V_AV1"}:
                    _dimensions(width,height);tracks.append(("video",width,height))
                elif track_type==2 and codec in {b"A_OPUS",b"A_VORBIS"}:tracks.append(("audio",0,0))
                else:raise MediaError("不支持的WebM音视频轨道")
        elif i==0x1F43B675:
            clusters.append((a,b))
    seen=0;had_cluster=bool(clusters)
    # Chrome streams use unknown-sized segments/clusters. Descend successive
    # clusters with an explicit worklist rather than trusting the first timestamp.
    while clusters:
        a,b=clusters.pop();seen+=1
        if seen>4096:raise MediaError("WebM片段过多")
        stamp=0;relative=0
        def block_timestamp(x,y):
            if y-x<4:return 0
            _,p,_=_vint(raw,x,y,True)
            return struct.unpack(">h",raw[p:p+2])[0] if p+2<=y else 0
        for key,x,y in _ebml(raw,a,b):
            if key==0x1F43B675:clusters.append((x,y))
            elif key==0xE7:stamp=_uint(raw,x,y)
            elif key==0xA3:relative=max(relative,block_timestamp(x,y))
            elif key==0xA0:
                for k,u,v in _ebml(raw,x,y):
                    if k==0xA1:relative=max(relative,block_timestamp(u,v))
        max_time=max(max_time,stamp+relative)
    if not (1<=len(tracks)<=2) or not had_cluster or scale<=0 or scale>1_000_000_000:
        raise MediaError("缺少有效WebM轨道或帧")
    if duration is not None and not (0<=duration<1e12):raise MediaError("无效WebM时长")
    dur=_duration(max(duration or 0,max_time)*scale/1_000_000)
    videos=[t for t in tracks if t[0]=="video"]
    if kind=="audio" and videos:raise MediaError("音频上传不能包含视频")
    if kind=="video" and len(videos)!=1:raise MediaError("缺少有效视频轨道")
    w,h=videos[0][1:] if videos else (0,0)
    return Media(raw,"video/webm" if videos else "audio/webm","webm",w,h,dur)


def _boxes(data,start,end):
    pos=start;count=0
    while pos<end:
        count+=1
        if count>50000 or end-pos<8:raise MediaError("无效MP4结构")
        size=int.from_bytes(data[pos:pos+4],"big");key=data[pos+4:pos+8];header=8
        if size==1:
            if end-pos<16:raise MediaError("无效MP4结构")
            size=int.from_bytes(data[pos+8:pos+16],"big");header=16
        elif size==0:size=end-pos
        if size<header or pos+size>end:raise MediaError("MP4长度错误")
        yield key,pos+header,pos+size
        pos+=size


def _children(data,start,end):return list(_boxes(data,start,end))

def _box(data,start,end,key):
    return next(((a,b) for k,a,b in _boxes(data,start,end) if k==key),None)


def _mp4(raw,kind):
    top=_children(raw,0,len(raw))
    ftyp=next(((a,b) for k,a,b in top if k==b"ftyp"),None)
    moov=next(((a,b) for k,a,b in top if k==b"moov"),None)
    if not ftyp or not moov or not any(k==b"mdat" and b>a for k,a,b in top):
        raise MediaError("缺少MP4头、元数据或帧")
    a,b=ftyp
    if b-a<8 or raw[a:a+4] not in {b"isom",b"iso2",b"iso5",b"iso6",b"mp41",b"mp42",b"avc1",b"M4A ",b"M4V ",b"dash"}:
        raise MediaError("不支持的MP4容器类型")
    tracks=[];max_duration=0;scales={};defaults={}
    for key,a,b in _boxes(raw,*moov):
        if key==b"mvex":
            for k,u,v in _boxes(raw,a,b):
                if k==b"trex" and v-u>=16:
                    defaults[int.from_bytes(raw[u+4:u+8],"big")]=int.from_bytes(raw[u+12:u+16],"big")
            continue
        if key!=b"trak":continue
        mdia=_box(raw,a,b,b"mdia");tkhd=_box(raw,a,b,b"tkhd")
        if not mdia:raise MediaError("缺少MP4轨道元数据")
        hdlr=_box(raw,*mdia,b"hdlr");mdhd=_box(raw,*mdia,b"mdhd");minf=_box(raw,*mdia,b"minf")
        if not hdlr or not mdhd or not minf or hdlr[1]-hdlr[0]<12:raise MediaError("缺少MP4轨道信息")
        typ=raw[hdlr[0]+8:hdlr[0]+12];u,v=mdhd;version=raw[u]
        if version==0 and v-u>=20:
            timescale=int.from_bytes(raw[u+12:u+16],"big");duration=int.from_bytes(raw[u+16:u+20],"big")
        elif version==1 and v-u>=32:
            timescale=int.from_bytes(raw[u+20:u+24],"big");duration=int.from_bytes(raw[u+24:u+32],"big")
        else:raise MediaError("无效MP4时长")
        if not timescale or not tkhd or tkhd[1]-tkhd[0]<24:raise MediaError("无效MP4时间尺度")
        tkbase=tkhd[0];track_id_offset=20 if raw[tkbase]==1 else 12
        track_id=int.from_bytes(raw[tkbase+track_id_offset:tkbase+track_id_offset+4],"big")
        if not track_id or track_id in scales:raise MediaError("无效MP4轨道编号")
        scales[track_id]=timescale
        max_duration=max(max_duration,duration*1000/timescale)
        dinf=_box(raw,*minf,b"dinf")
        if dinf:
            dref=_box(raw,*dinf,b"dref")
            if dref and dref[1]-dref[0]>=8:
                for dk,da,db in _boxes(raw,dref[0]+8,dref[1]):
                    if dk!=b"url " or db-da<4 or not (int.from_bytes(raw[da+1:da+4],"big")&1):
                        raise MediaError("禁止MP4外部媒体引用")
        stbl=_box(raw,*minf,b"stbl")
        stsd=_box(raw,*stbl,b"stsd") if stbl else None
        if not stsd or stsd[1]-stsd[0]<8:raise MediaError("缺少MP4编码描述")
        entries=_children(raw,stsd[0]+8,stsd[1]);codecs={k for k,_,_ in entries}
        if typ==b"vide":
            if not codecs or not codecs<={b"avc1",b"avc3",b"hvc1",b"hev1",b"av01",b"vp09"} or not tkhd or tkhd[1]-tkhd[0]<8:
                raise MediaError("不支持的MP4视频编码")
            width=int.from_bytes(raw[tkhd[1]-8:tkhd[1]-4],"big")>>16;height=int.from_bytes(raw[tkhd[1]-4:tkhd[1]],"big")>>16
            _dimensions(width,height);tracks.append(("video",width,height))
        elif typ==b"soun" and codecs and codecs<={b"mp4a",b"Opus",b"opus"}:
            tracks.append(("audio",0,0))
        else:raise MediaError("不支持的MP4轨道")
    track_end={}
    # Fragmented MediaRecorder MP4 usually reports only the first frame in moov.
    # Inspect every tfdt/trun timeline so 120-second cap cannot be bypassed.
    for key,a,b in top:
        if key!=b"moof":continue
        for item,u,v in _boxes(raw,a,b):
            if item!=b"traf":continue
            tfhd=_box(raw,u,v,b"tfhd")
            if not tfhd or tfhd[1]-tfhd[0]<8:raise MediaError("无效MP4片段轨道")
            x,y=tfhd;flags=int.from_bytes(raw[x+1:x+4],"big")
            track_id=int.from_bytes(raw[x+4:x+8],"big")
            if track_id not in scales:raise MediaError("未知MP4片段轨道")
            cursor=x+8
            if flags&1:cursor+=8
            if flags&2:cursor+=4
            default=defaults.get(track_id,0)
            if flags&8:
                if cursor+4>y:raise MediaError("无效MP4默认时长")
                default=int.from_bytes(raw[cursor:cursor+4],"big")
            start=track_end.get(track_id,0)
            tfdt=_box(raw,u,v,b"tfdt")
            if tfdt:
                x,y=tfdt;length=8 if raw[x]==1 else 4
                if y-x<4+length:raise MediaError("无效MP4解码时间")
                start=int.from_bytes(raw[x+4:x+4+length],"big")
            total=0
            for k,x,y in _boxes(raw,u,v):
                if k!=b"trun":continue
                if y-x<8:raise MediaError("无效MP4样本列表")
                flags=int.from_bytes(raw[x+1:x+4],"big")
                count=int.from_bytes(raw[x+4:x+8],"big")
                if count>1_000_000:raise MediaError("MP4样本数量过大")
                cursor=x+8+(4 if flags&1 else 0)+(4 if flags&4 else 0)
                stride=4*sum(bool(flags&f) for f in (0x100,0x200,0x400,0x800))
                if cursor+count*stride>y:raise MediaError("MP4样本结构错误")
                if flags&0x100:
                    total+=sum(int.from_bytes(raw[cursor+i*stride:cursor+i*stride+4],"big") for i in range(count))
                elif count and default:
                    total+=count*default
                elif count:
                    raise MediaError("无法确认MP4样本时长")
            end=start+total;track_end[track_id]=max(track_end.get(track_id,0),end)
            max_duration=max(max_duration,end*1000/scales[track_id])
            _duration(max_duration)
    videos=[t for t in tracks if t[0]=="video"]
    if not (1<=len(tracks)<=2) or (kind=="audio" and videos) or (kind=="video" and len(videos)!=1):
        raise MediaError("音视频轨道不符合上传类型")
    w,h=videos[0][1:] if videos else (0,0)
    return Media(raw,"video/mp4" if videos else "audio/mp4","mp4" if videos else "m4a",w,h,_duration(max_duration))


def _file(raw,filename):
    ext=PurePath(filename or "").suffix.lower()
    if ext==".pdf":
        if not raw.startswith(b"%PDF-") or b"%%EOF" not in raw[-2048:]:raise MediaError("无效PDF文档")
        if re.search(rb"/(?:Javascript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia)\b",raw,re.I):
            raise MediaError("拒绝含活动内容的PDF")
        return Media(raw,"application/pdf","pdf")
    if ext not in {".txt",".md",".csv",".json",".log"}:raise MediaError("仅支持 UTF-8 文本文档与PDF")
    try:text=raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:raise MediaError("文件必须为UTF-8文本") from exc
    if not text or any(ord(c)<32 and c not in "\n\r\t" for c in text):raise MediaError("文件不是有效文本")
    if ext==".json":
        try:json.loads(text)
        except (ValueError,RecursionError) as exc:raise MediaError("无效JSON文档") from exc
    return Media(raw,"text/plain; charset=utf-8","txt")


def validate_media(raw,filename,kind):
    if kind not in {"image","sticker","audio","video","file"}:raise MediaError("不支持该附件类型")
    if not raw or len(raw)>(MAX_SMALL_BYTES if kind in {"image","sticker","file"} else MAX_MEDIA_BYTES):
        raise MediaError("附件大小超出限制")
    try:
        if kind in {"image","sticker"}:return _image(raw,kind=="sticker")
        if kind=="file":return _file(raw,filename)
        if raw.startswith(b"RIFF") and raw[8:12]==b"WAVE" and kind=="audio":return _wav(raw)
        if raw.startswith(b"\x1a\x45\xdf\xa3"):return _webm(raw,kind)
        return _mp4(raw,kind)
    except MediaError:raise
    except (ValueError,IndexError,OverflowError,struct.error) as exc:raise MediaError("无效音视频容器") from exc
