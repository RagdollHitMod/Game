import numpy as np
L=lambda n:np.fromfile(n,dtype=np.float32)
A0,A1,B,C=[L(n+'.bin') for n in ['A0','A1','B','C']]
ok=np.isfinite(A0)&np.isfinite(A1)&np.isfinite(B)&np.isfinite(C)&(np.abs(A0)<1e4)&(np.abs(B)<1e4)&(np.abs(C)<1e4)
noise=np.abs(A1-A0)
dB=B-A1; dC=C-B
m=ok&(dB>0.5)&(dC<-0.5)&(noise<0.1)
idx=np.nonzero(m)[0]
print('candidates',len(idx))
for i in idx[:60]: print(i*4, round(float(A1[i]),3), round(float(B[i]),3), round(float(C[i]),3))
np.save('cand.npy',idx)
