'use strict';
// Optional guard for Node test workers, never imported by the product.
// Fixtures use fake drivers and anonymous loopback ports. Reject outbound
// TCP sockets and the installed hub address even if a new test forgets its mock.
const {Socket}=require('node:net');
const connect=Socket.prototype.connect;
Socket.prototype.connect=function(...args){
 const request=Array.isArray(args[0])?args[0]:args;
 const opts=typeof request[0]==='object'?request[0]:{port:request[0],host:request[1]};
 if(opts&&opts.port!==undefined){
  const port=Number(opts.port),host=opts.host||'localhost';
  if(!['127.0.0.1','localhost','::1'].includes(host)||!Number.isInteger(port)||port<=0||[48731,48732,48733].includes(port))
   throw Error('This test may only use the temporary loopback fixture');
 }
 return Reflect.apply(connect,this,args)
};
