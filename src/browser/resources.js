const embeddedData=()=>globalThis.__DREAM_DJ_EMBEDDED__;
export async function readJSON(url,embedded=embeddedData()){
  if(embedded){if(!Object.hasOwn(embedded.json,url))throw new Error(`Content not embedded: ${url}`);return structuredClone(embedded.json[url]);}
  const response=await fetch(url);if(!response.ok)throw new Error(`${url}: ${response.status}`);return response.json();
}
export async function readAudio(url){
  if(url.startsWith('data:')){
    const [header,data]=url.split(',',2);if(!header.endsWith(';base64'))throw new Error('Embedded audio must be base64');
    const bytes=atob(data),buffer=new Uint8Array(bytes.length);for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);return buffer.buffer;
  }
  if(embeddedData())throw new Error(`Audio not embedded: ${url}`);
  const response=await fetch(url);if(!response.ok)throw new Error(`Audio ${url}: ${response.status}`);return response.arrayBuffer();
}
