package fr.pupitre.atelier;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Debug;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.util.UUID;

/** Bounded chunk export, published only after the exact expected byte count is written. */
public final class StudioFiles {
 private final Activity activity;private OutputStream out;private Uri uri;private File temp,target;private String token;private long expected,written;
 public StudioFiles(Activity a){activity=a;}
 public synchronized String begin(String name,String mime,long bytes){
  if(out!=null||bytes<1||bytes>1073741824L)return "error";
  try{String safe=name.replaceAll("[^A-Za-z0-9._-]","_");if(safe.length()>150)safe=safe.substring(safe.length()-150);token=UUID.randomUUID().toString();expected=bytes;written=0;
   if(Build.VERSION.SDK_INT>=29){ContentValues v=new ContentValues();v.put(MediaStore.MediaColumns.DISPLAY_NAME,safe);v.put(MediaStore.MediaColumns.MIME_TYPE,mime);v.put(MediaStore.MediaColumns.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/Pupitre");v.put(MediaStore.MediaColumns.IS_PENDING,1);uri=activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,v);if(uri==null)throw new IOException();out=activity.getContentResolver().openOutputStream(uri);}
   else{File dir=new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),"Pupitre");dir.mkdirs();target=new File(dir,safe);if(target.exists())target=new File(dir,token+"-"+safe);temp=new File(dir,token+".partial");out=new FileOutputStream(temp);}
   if(out==null)throw new IOException();return token;
  }catch(Exception e){abortInternal();return "error";}
 }
 public synchronized boolean append(String id,String data,long offset){
  if(out==null||!id.equals(token)||data.length()>350000||offset!=written)return false;
  try{byte[] b=Base64.decode(data,Base64.DEFAULT);if(b.length>262144||written+b.length>expected)throw new IOException();out.write(b);written+=b.length;return true;}catch(Exception e){abortInternal();return false;}
 }
 public synchronized String finish(String id){
  if(out==null||!id.equals(token)||written!=expected){abortInternal();return "error";}
  try{out.flush();out.close();out=null;if(uri!=null){ContentValues v=new ContentValues();v.put(MediaStore.MediaColumns.IS_PENDING,0);activity.getContentResolver().update(uri,v,null,null);}else if(!temp.renameTo(target))throw new IOException();uri=null;temp=null;target=null;token=null;return "ok";}catch(Exception e){abortInternal();return "error";}
 }
 public synchronized void abort(String id){if(id.equals(token))abortInternal();}
 public synchronized void dispose(){abortInternal();}
 private void abortInternal(){try{if(out!=null)out.close();}catch(Exception ignored){}out=null;if(uri!=null)try{activity.getContentResolver().delete(uri,null,null);}catch(Exception ignored){};if(temp!=null)temp.delete();uri=null;temp=null;target=null;token=null;}
 public String diagnostics(){JSONObject o=new JSONObject();try{ActivityManager am=(ActivityManager)activity.getSystemService(Activity.ACTIVITY_SERVICE);ActivityManager.MemoryInfo m=new ActivityManager.MemoryInfo();am.getMemoryInfo(m);o.put("systemTotalBytes",m.totalMem);o.put("systemAvailableBytes",m.availMem);o.put("systemLowMemory",m.lowMemory);o.put("processPssBytes",Debug.getPss()*1024L);o.put("processPssScope","Host activity process; WebView renderer may be separate");Runtime r=Runtime.getRuntime();o.put("javaHeapUsedBytes",r.totalMemory()-r.freeMemory());o.put("javaHeapMaxBytes",r.maxMemory());o.put("androidAPI",Build.VERSION.SDK_INT);o.put("model",Build.MANUFACTURER+" "+Build.MODEL);o.put("nativeXrunsMeasured",false);o.put("physicalLatencyMeasured",false);}catch(Exception ignored){}return o.toString();}
}


