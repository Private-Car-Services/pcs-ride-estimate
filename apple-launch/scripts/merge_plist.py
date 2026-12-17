import sys,plistlib,re
p,add=sys.argv[1],open(sys.argv[2]).read()
d=plistlib.load(open(p,'rb')); d.update(plistlib.loads(('<?xml version="1.0"?><plist version="1.0"><dict>'+add+'</dict></plist>').encode()))
plistlib.dump(d,open(p,'wb'))
