/** Exact trusted admin/public renderer pairs. Never derive a different host
 * from an arbitrary deployment name or use loopback from a remote origin. */
export function trustedPreviewOrigin(adminOrigin:string):string|null{
 switch(adminOrigin){
  case 'http://127.0.0.1:15173':return 'http://127.0.0.1:13471';
  case 'http://localhost:15173':return 'http://localhost:13471';
  case 'https://admin.eysnter.cn':return 'https://blog.eysnter.cn';
  default:return null;
 }
}