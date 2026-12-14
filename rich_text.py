def plain(x):
 if isinstance(x,str):return x
 if isinstance(x,list):return '\n'.join(filter(None,map(plain,x)))
 if not isinstance(x,dict):return ''
 if x.get('_')=='TextCustomEmoji':return x.get('alt','')
 if x.get('_')=='TextConcat':return ''.join(map(plain,x['texts']))
 return '\n'.join(filter(None,(plain(x.get(k)) for k in ('title','text','blocks','items','caption','credit'))))

def message_text(message):
 rich=getattr(message,'rich_message',None)
 return ((plain(rich.to_dict()) if rich else '') or message.raw_text or '').strip()
