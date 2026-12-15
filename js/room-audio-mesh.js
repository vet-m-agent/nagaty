// Audio-only peer mesh. The transport supplies authenticated room participants
// and routes messages only between players who explicitly joined the same call.
// ICE configuration is injected at join. Never bundle reusable relay credentials.
export class RoomAudioMesh {
  constructor({id,send,onTrack=()=>{},onState=()=>{},iceServers=[]}) {
    if(typeof id!=='string'||!id||typeof send!=='function')throw new Error('Missing audio identity or transport');
    this.id=id;this.send=send;this.onTrack=onTrack;this.onState=onState;this.iceServers=iceServers;
    this.members=new Set();this.links=new Map();this.stream=null;this.joinGeneration=0;
  }
  async join(stream=null){
    if(this.stream)return;
    const generation=++this.joinGeneration;
    const media=stream||await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true}});
    if(generation!==this.joinGeneration){media.getTracks().forEach(t=>t.stop());return;}
    if(!media.getAudioTracks().length){media.getTracks().forEach(t=>t.stop());throw new Error('No audio track');}
    if(this.stream){if(media!==this.stream)media.getTracks().forEach(t=>t.stop());return;}
    this.stream=media;
    this.#sync();
  }
  setMembers(ids){
    const remaining=new Set(ids.filter(id=>typeof id==='string'&&id&&id!==this.id));
    if(remaining.size>5)throw new Error('Audio room exceeds six participants');
    this.members=remaining;
    this.#sync();
  }
  #sync(){
    for(const [peer,link] of this.links){if(!this.members.has(peer))this.#drop(peer,link);}
    if(!this.stream)return;
    for(const peer of this.members){
      if(this.links.has(peer))continue;
      const link=this.#link(peer);
      if(this.id<peer)this.#offer(peer,link).catch(()=>this.onState(peer,'failed'));
    }
  }
  #link(peer){
    const pc = new RTCPeerConnection({iceServers:this.iceServers});
    const link={pc,pending:[],chain:Promise.resolve()};
    this.links.set(peer,link);
    for(const track of this.stream.getAudioTracks())pc.addTrack(track,this.stream);
    pc.ontrack=e=>{if(this.links.get(peer)===link && e.track.kind==='audio')this.onTrack(peer,new MediaStream([e.track]));};
    pc.onconnectionstatechange=()=>{if(this.links.get(peer)===link)this.onState(peer,pc.connectionState);};
    pc.onicecandidate=e=>{
      if(e.candidate&&this.links.get(peer)===link)Promise.resolve(this.send(peer,{ice:e.candidate.toJSON()})).catch(()=>this.onState(peer,'failed'));
    };
    return link;
  }
  async #offer(peer,link){
    const {pc}=link;
    await pc.setLocalDescription(await pc.createOffer());
    if(this.links.get(peer)===link)await this.send(peer,{sdp:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
  }
  async receive(from,signal){
    if(!this.stream||!this.members.has(from)||!signal||typeof signal!=='object')return;
    const link=this.links.get(from)||this.#link(from);
    const {pc}=link;
    const handle=async()=>{
      if(this.links.get(from)!==link)return;
      if(signal.ice&&typeof signal.ice.candidate==='string'&&signal.ice.candidate.length<4096){
        if(pc.remoteDescription)await pc.addIceCandidate(signal.ice);
        else if(link.pending.length<32)link.pending.push(signal.ice);
        return;
      }
      const d=signal.sdp;
      if(!d||typeof d.sdp!=='string'||d.sdp.length>64000)return;
      const isOffer=d.type==='offer'&&from<this.id&&pc.signalingState==='stable'&&!pc.remoteDescription;
      const isAnswer=d.type==='answer'&&from>this.id&&pc.signalingState==='have-local-offer';
      if(!isOffer&&!isAnswer)return;
      await pc.setRemoteDescription({type:d.type,sdp:d.sdp});
      for(const candidate of link.pending.splice(0))await pc.addIceCandidate(candidate).catch(()=>{});
      if(isOffer){
        await pc.setLocalDescription(await pc.createAnswer());
        if(this.links.get(from)===link)await this.send(from,{sdp:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
      }
    };
    link.chain=link.chain.then(handle).catch(()=>this.onState(from,'failed'));
    await link.chain;
  }
  mute(value){for(const track of this.stream?.getAudioTracks()||[])track.enabled=!value;}
  #drop(peer,link){
    this.links.delete(peer);link.pc.onicecandidate=null;link.pc.ontrack=null;
    link.pc.onconnectionstatechange=null;link.pc.close();
    this.onTrack(peer,null);this.onState(peer,'left');
  }
  leave(){
    this.joinGeneration++;
    for(const [peer,link] of this.links)this.#drop(peer,link);
    this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.members.clear();
  }
}
