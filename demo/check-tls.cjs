// Exercise the generated certificate on loopback without opening a Wi-Fi listener.
const {dir}=require('./local.cjs')
const fs=require('fs'),path=require('path'),https=require('https'),{X509Certificate}=require('crypto')
const file=name=>fs.readFileSync(path.join(dir,name))
const cert=file('server.pem'),ip=new X509Certificate(cert).subject.replace(/^CN=/,'')
const server=https.createServer({cert,key:file('server.key')},(_,res)=>res.end('ok'))
server.listen(0,'127.0.0.1',()=>{
 const req=https.get({hostname:"127.0.0.1",port:server.address().port,ca:file('CivicRoads-local.crt'),checkServerIdentity:(_,peer)=>require('tls').checkServerIdentity(ip,peer)},r=>{
 r.resume()
 if(r.statusCode===200&&r.socket.authorized)console.log('TLS chain and private IP verified on loopback')
 else process.exitCode=1
 server.close()
 })
 req.on('error',e=>{console.error(e.code);server.close();process.exitCode=1})
})
