import sys,math;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np, matplotlib;matplotlib.use('Agg')
import matplotlib.pyplot as plt
from mountain_shape import mountain
xs=np.arange(-45,45,0.8);zs=np.arange(-78,-30,0.8)
X,Z=np.meshgrid(xs,zs);H=np.vectorize(mountain)(X,Z)
print(H.max(), H[(abs(X-9)<.5)&(abs(Z+46.5)<.5)])
fig=plt.figure(figsize=(14,6));ax=fig.add_subplot(121,projection='3d')
from matplotlib.colors import LightSource
ls=LightSource(315,40);rgb=ls.shade(H,plt.cm.terrain,vert_exag=1,blend_mode='soft')
ax.plot_surface(X,Z,H,facecolors=rgb,rstride=1,cstride=1,linewidth=0,antialiased=False);ax.view_init(24,-70);ax.set_box_aspect((90,48,40))
ax2=fig.add_subplot(122);ax2.imshow(ls.hillshade(H,vert_exag=2),cmap='gray',extent=(-45,45,-30,-78));
plt.savefig('mountain.png',dpi=70)
