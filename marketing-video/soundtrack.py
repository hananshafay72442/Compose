import wave,math,random,struct
random.seed(42)
rate=48000
length=24
buf=bytearray()
for i in range(rate*length):
    t=i/rate; b=t*130/60; p=b%1*60/130; h=(b*2)%1*30/130
    kick=.40*math.sin(2*math.pi*(54*p+8*(1-math.exp(-p*45))))*math.exp(-p*22)
    hat=.065*(random.random()*2-1)*math.exp(-h*50)
    bass=.10*math.sin(2*math.pi*[55,65.406,73.416,65.406][int(b//4)%4]*t)*math.exp(-p*6)
    clap=.10*(random.random()*2-1)*math.exp(-p*34) if int(b)%2 else 0
    end=min(1,(length-t)*8)
    v=int(max(-.95,min(.95,(kick+hat+bass+clap)*end))*32767)
    buf.extend(struct.pack('<h',v))
with wave.open('public/compose-beat.wav','wb') as w:
    w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(buf)
