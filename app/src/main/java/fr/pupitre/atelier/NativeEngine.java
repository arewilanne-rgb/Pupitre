package fr.pupitre.atelier;
import android.webkit.JavascriptInterface;
import android.util.Base64;
import org.json.JSONObject;
/** All JNI control, snapshots and lifecycle changes use the same monitor. */
public final class NativeEngine {
 private static final boolean loaded;
 static {boolean ok=false;try{System.loadLibrary("pupitre_audio");ok=true;}catch(UnsatisfiedLinkError|SecurityException e){}loaded=ok;}
 private long handle=0;
 private static native long create(int rate,double seconds);
 private static native void destroy(long p);
 private static native void suspend(long p,boolean on);
 private static native String submit(long p,byte[] bytes);
 private static native String state(long p);
 private static native byte[] read(long p,int id,int count,boolean capture);
 @JavascriptInterface public boolean engineAvailable(){return loaded;}
 @JavascriptInterface public synchronized String engineStart(String json){
  engineStop();if(!loaded)return "{\"ok\":false,\"error\":\"bibliotheque absente\"}";
  try{JSONObject o=new JSONObject(json);Object hint=o.opt("latencyHint");
   double seconds=hint instanceof Number?((Number)hint).doubleValue():("playback".equals(hint)?0.10:0.016);
   handle=create(o.optInt("sampleRate",0),Math.max(0.004,Math.min(0.25,seconds)));
   return handle==0?"{\"ok\":false,\"error\":\"sortie audio indisponible\"}":state(handle);
  }catch(Exception e){engineStop();return "{\"ok\":false,\"error\":\"demarrage impossible\"}";}
 }
 @JavascriptInterface public synchronized String engineSubmit(String base64){
  if(handle==0)return "moteur ferme";try{return submit(handle,Base64.decode(base64,Base64.DEFAULT));}catch(Exception e){return "commande invalide";}
 }
 @JavascriptInterface public synchronized String engineState(){return handle==0?"{\"failed\":true}":state(handle);}
 @JavascriptInterface public double engineNow(){return (double)System.nanoTime();}
 @JavascriptInterface public synchronized String engineAnalyser(int id,int n){return Base64.encodeToString(read(handle,id,n,false),Base64.NO_WRAP);}
 @JavascriptInterface public synchronized String engineCapture(int id){return Base64.encodeToString(read(handle,id,0,true),Base64.NO_WRAP);}
 @JavascriptInterface public synchronized void engineSuspend(boolean on){if(handle!=0)suspend(handle,on);}
 @JavascriptInterface public synchronized void engineStop(){if(handle!=0){long p=handle;handle=0;destroy(p);}}
}


