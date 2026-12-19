import numpy as np, warnings; warnings.filterwarnings('ignore')
L=lambda n:np.fromfile(n,dtype=np.float32)
A1,B,C=[L(n+'.bin') for n in ['A1','B','C']]
n=len(A1)-4
def xf(M):
    s=M[2:n+2]; c=M[3:n+3]
    return np.abs(s*s+c*c-1)<2e-3
def rng(M): return (np.abs(M[:n])<200)&(np.abs(M[1:n+1])<200)
m=xf(A1)&xf(B)&xf(C)&rng(A1)&rng(B)&rng(C)
dx=B[:n]-A1[:n]; dx2=C[:n]-B[:n]
mv=m&(dx>0.3)&(dx2<-0.3)
idx=np.nonzero(mv)[0]
print(len(idx))
for i in idx[:80]: print(i*4, [round(float(v),3) for v in A1[i:i+4]],[round(float(v),3) for v in B[i:i+4]],[round(float(v),3) for v in C[i:i+4]])
np.save('xf.npy',idx)
