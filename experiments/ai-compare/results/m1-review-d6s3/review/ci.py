# Confidence intervals of the differences between A, B and C (PLAN 5.37,
# the review round of D6 and REFERENCE.md 3; asked by the user after the
# results, 2026-12-14, so outside the rules). Welch's t: 95 % of the
# difference of means (the t quantile by numeric integration). Hodges-Lehmann
# and the exact Mann-Whitney interval of 4 and 4: the 2nd and 15th of the 16
# differences (94.3 %) and the 1st and 16th (97.1 %).
#   cd review && python3 -I ci.py > ci.txt
import csv,statistics as st,math,json
rows=list(csv.DictReader(open('analysis.tsv'),delimiter='\t'))
# read: the input of the last call less that of the first (S9, #201)
def calls(f):
    seen=set();o=[]
    for l in open(f):
        try:j=json.loads(l)
        except:continue
        m=j.get('message') or {}
        if j.get('type')!='assistant' or 'usage' not in m or m.get('id') in seen:continue
        seen.add(m['id']);u=m['usage'];o.append(u['input_tokens']+u.get('cache_creation_input_tokens',0)+u.get('cache_read_input_tokens',0))
    return o
g={}
for r in rows:
    v=r['name'][0]; c=calls(r['app']+'.transcript.jsonl')
    g.setdefault(v,[]).append(dict(out=int(r['out']),sum=int(r['sum']),read=c[-1]-c[0]))
from math import sqrt
def welch(a,b):
    ma,mb=st.mean(a),st.mean(b);va,vb=st.variance(a),st.variance(b)
    se=sqrt(va/len(a)+vb/len(b));df=(va/len(a)+vb/len(b))**2/((va/len(a))**2/(len(a)-1)+(vb/len(b))**2/(len(b)-1))
    # t quantile via scipy-free: interpolate
    t=tinv(df);d=ma-mb;return d,d-t*se,d+t*se,df
def tinv(df):
    # 0.975 quantile of t by bisection on CDF (numeric integration)
    import math
    def pdf(x):return math.gamma((df+1)/2)/(math.sqrt(df*math.pi)*math.gamma(df/2))*(1+x*x/df)**(-(df+1)/2)
    def cdf(x,n=4000):
        h=x/n;s=0.5*(pdf(0)+pdf(x))
        for i in range(1,n):s+=pdf(i*h)
        return 0.5+s*h
    lo,hi=0,20
    for _ in range(60):
        mid=(lo+hi)/2
        if cdf(mid)<0.975:lo=mid
        else:hi=mid
    return lo
for key in ['out','read','sum']:
    for x,y in [('A','B'),('C','B'),('A','C')]:
        a=[d[key] for d in g[x]];b=[d[key] for d in g[y]]
        diffs=sorted(i-j for i in a for j in b)
        hl=st.median(diffs)
        d,lo,hi,df=welch(a,b)
        print(f"{key:4} {x}-{y}: mean diff {d:8.0f}  Welch95% [{lo:8.0f},{hi:8.0f}] df={df:.1f} | HL {hl:7.0f}  MW94.3% [{diffs[1]},{diffs[14]}]  MW97.1% [{diffs[0]},{diffs[15]}]")
