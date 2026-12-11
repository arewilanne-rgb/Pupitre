package fr.pupitre.atelier;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.webkit.WebView;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/** Explicit all-files permission or user-granted SAF folder. Read-only scan, bounded batches. */
public final class BankFolderScanner {
    public static final int REQUEST=4102, ACCESS_REQUEST=4103, READ_REQUEST=4104;
    private final Activity activity;
    private final WebView web;
    private final SharedPreferences preferences;
    private final ConcurrentHashMap<String,Uri> files=new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String,SafLocation> safFiles=new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String,String> parents=new ConcurrentHashMap<>();
    private static final class SafLocation{final Uri tree;final String parent;SafLocation(Uri t,String p){tree=t;parent=p;}}
    private final AtomicBoolean running=new AtomicBoolean(false),cancelled=new AtomicBoolean(false),disposed=new AtomicBoolean(false);
    private final Object batchLock=new Object();
    private String waitingBatch=null;
    private boolean waitingPermission=false;
    private JSONArray batch=new JSONArray();
    private String session="";
    private int batchNumber=0;
    public BankFolderScanner(Activity a,WebView w){activity=a;web=w;preferences=a.getSharedPreferences("bank-scan",0);}
    public boolean hasStorageAccess(){
        if(Build.VERSION.SDK_INT>=30)return Environment.isExternalStorageManager();
        return activity.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE)==PackageManager.PERMISSION_GRANTED;
    }
    public void storage(final boolean requestAccess){
        if(hasStorageAccess()){scan(null);return;}
        if(!requestAccess){error("Accès à tous les fichiers désactivé. Utilise Autoriser et rechercher partout.");return;}
        activity.runOnUiThread(new Runnable(){@Override public void run(){
            waitingPermission=true;
            try {
                if(Build.VERSION.SDK_INT>=30){
                    Intent i=new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,Uri.parse("package:"+activity.getPackageName()));
                    try{activity.startActivityForResult(i,ACCESS_REQUEST);}catch(Exception e){activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION),ACCESS_REQUEST);}
                }else activity.requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE},READ_REQUEST);
            }catch(Exception e){waitingPermission=false;error("Autorisation indisponible. Tu peux toujours choisir un dossier.");}
        }});
    }
    public boolean permissions(int request){
        if(request!=READ_REQUEST)return false;
        permissionReturned();return true;
    }
    private void permissionReturned(){
        if(!waitingPermission)return;waitingPermission=false;
        if(hasStorageAccess())scan(null);else error("Accès non accordé. Active Autoriser l’accès à tous les fichiers ou choisis un dossier.");
    }
    public void pick(){activity.runOnUiThread(new Runnable(){@Override public void run(){
        try{activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION),REQUEST);}
        catch(Exception e){error("Sélecteur de dossier indisponible");}
    }});}
    public void rescan(){String value=preferences.getString("tree",null);if(value==null){error("Choisis d’abord un dossier");return;}scan(Uri.parse(value));}
    public boolean result(int request,int result,Intent data){
        if(request==ACCESS_REQUEST){permissionReturned();return true;}
        if(request!=REQUEST)return false;
        if(result!=Activity.RESULT_OK||data==null||data.getData()==null){send(new JSONObject(),true);return true;}
        Uri tree=data.getData();
        try{activity.getContentResolver().takePersistableUriPermission(tree,data.getFlags()&Intent.FLAG_GRANT_READ_URI_PERMISSION);preferences.edit().putString("tree",tree.toString()).apply();scan(tree);}
        catch(Exception e){error("Accès au dossier refusé. Choisis un dossier autorisé par Android.");}
        return true;
    }
    public void acknowledge(String id){synchronized(batchLock){if(id.equals(waitingBatch)){waitingBatch=null;batchLock.notifyAll();}}}
    public void cancel(){cancelled.set(true);}
    public void dispose(){disposed.set(true);cancelled.set(true);synchronized(batchLock){waitingBatch=null;batchLock.notifyAll();}}
    private ArrayList<File> roots(){
        ArrayList<File> roots=new ArrayList<>();roots.add(Environment.getExternalStorageDirectory());
        if(Build.VERSION.SDK_INT>=30){StorageManager sm=(StorageManager)activity.getSystemService(Activity.STORAGE_SERVICE);if(sm!=null)for(StorageVolume v:sm.getStorageVolumes()){File f=v.getDirectory();if(f!=null)roots.add(f);}}
        // Older releases: derive mounted roots from public Android/data paths.
        for(File f:activity.getExternalFilesDirs(null)){if(f==null)continue;File p=f;for(int i=0;i<4&&p!=null;i++)p=p.getParentFile();if(p!=null)roots.add(p);}
        return roots;
    }
    private void add(Uri uri,String name,long size)throws Exception{add(uri,name,size,new File(uri.getPath()).lastModified(),null);}
    private void add(Uri uri,String name,long size,long modified,SafLocation saf)throws Exception{
        String token=UUID.randomUUID().toString();files.put(token,uri);if(saf!=null)safFiles.put(token,saf);
        JSONObject item=new JSONObject();item.put("name",name);item.put("size",size);item.put("sourceId",uri.toString());item.put("modified",modified);item.put("url","https://appassets.androidplatform.net/bank-import/"+token);batch.put(item);
        if(batch.length()>=24)flush(false,new JSONObject());
    }
    private void flush(boolean done,JSONObject extra)throws Exception{
        if(disposed.get()||(cancelled.get()&&!done))return;
        final String id=session+"-"+(batchNumber++);
        extra.put("session",session);extra.put("batch",id);extra.put("done",done);extra.put("files",batch);extra.put("stopped",cancelled.get());
        synchronized(batchLock){waitingBatch=id;send(extra,false);
            // Import owns these short-lived file tokens until it acknowledges the batch.
            long deadline=System.currentTimeMillis()+600000;
            while(waitingBatch!=null&&!disposed.get()){if(System.currentTimeMillis()>deadline)throw new java.io.IOException("Batch acknowledgement timeout");batchLock.wait(1000);}
        }
        files.clear();safFiles.clear();batch=new JSONArray();
    }
    private void progress(long visited){JSONObject o=new JSONObject();try{o.put("progress",true);o.put("visited",visited);o.put("session",session);}catch(Exception ignored){}send(o,false);}
    private void scan(final Uri tree){
        if(!running.compareAndSet(false,true)){error("Un scan est déjà en cours");return;}
        cancelled.set(false);session=UUID.randomUUID().toString();batchNumber=0;batch=new JSONArray();files.clear();safFiles.clear();parents.clear();
        new Thread(new Runnable(){@Override public void run(){
            try{
                JSONObject report=new JSONObject();
                if(tree==null){
                    final ArrayList<File> volumes=roots();JSONArray names=new JSONArray();java.util.HashSet<String> rootNames=new java.util.HashSet<>();for(File f:volumes)if(rootNames.add(f.getPath()))names.put(f.getPath());
                    StorageWalker.Stats s=StorageWalker.walk(volumes,new StorageWalker.Listener(){
                        @Override public boolean cancelled(){return cancelled.get();}
                        @Override public void file(File f)throws Exception{add(Uri.fromFile(f),f.getName(),f.length());}
                        @Override public void progress(long n){BankFolderScanner.this.progress(n);}
                    });
                    report.put("visited",s.visited);report.put("unreadable",s.unreadable);report.put("unrelatedArchives",s.unrelatedArchives);report.put("oversized",s.oversized);report.put("unsupported",s.unsupported);report.put("roots",names);
                }else{
                    long visited=0,unsupported=0,unreadable=0;ArrayDeque<String> queue=new ArrayDeque<>();queue.add(DocumentsContract.getTreeDocumentId(tree));java.util.HashSet<String> seen=new java.util.HashSet<>();
                    while(!queue.isEmpty()&&!cancelled.get()){
                        String parent=queue.removeFirst();if(!seen.add(parent))continue;
                        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,parent);
                        try(Cursor c=activity.getContentResolver().query(children,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE,DocumentsContract.Document.COLUMN_SIZE,DocumentsContract.Document.COLUMN_LAST_MODIFIED},null,null,null)){
                            if(c==null){unreadable++;continue;}
                            while(c.moveToNext()&&!cancelled.get()){
                                visited++;if(visited%500==0)progress(visited);
                                String id=c.getString(0),name=c.getString(1),mime=c.getString(2);
                                if(DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)){parents.put(id,parent);queue.add(id);continue;}
                                if(name==null)continue;
                                if(StorageWalker.candidate(name))add(DocumentsContract.buildDocumentUriUsingTree(tree,id),name,c.isNull(3)?-1:c.getLong(3),c.isNull(4)?0:c.getLong(4),new SafLocation(tree,parent));else if(StorageWalker.unsupported(name))unsupported++;
                            }
                        }catch(SecurityException e){unreadable++;}
                    }
                    report.put("visited",visited);report.put("unsupported",unsupported);report.put("unreadable",unreadable);
                }
                if(cancelled.get())batch=new JSONArray();
                flush(true,report);
            }catch(Exception e){error("Recherche interrompue : "+e.getClass().getSimpleName()+". Vérifie les autorisations et relance le scan.");}
            finally{running.set(false);files.clear();}
        }},"PupitreBankScan").start();
    }
    private Uri related(String token,Uri source,String relative)throws Exception{
        relative=relative.replace('\\','/');if(relative.startsWith("/")||relative.contains(":"))throw new java.io.IOException();
        if("file".equals(source.getScheme())){
            File f=new File(new File(source.getPath()).getParentFile(),relative).getCanonicalFile();boolean allowed=false;
            // 3.29.38 : Android/data et Android/obb refusés quelle que soit la casse (le stockage partagé ignore la casse)
            for(File root:roots()){String base=root.getCanonicalPath();if(!f.getPath().startsWith(base+File.separator))continue;String rel=f.getPath().substring(base.length()).toLowerCase(java.util.Locale.ROOT);if(!rel.startsWith("/android/data/")&&!rel.startsWith("/android/obb/"))allowed=true;}
            if(!allowed||!f.isFile())throw new java.io.IOException();return Uri.fromFile(f);
        }
        SafLocation loc=safFiles.get(token);if(loc==null)throw new java.io.IOException();String current=loc.parent;
        for(String segment:relative.split("/")){
            if(segment.isEmpty()||segment.equals("."))continue;
            if(segment.equals("..")){current=parents.get(current);if(current==null)throw new java.io.IOException();continue;}
            String found=null;Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(loc.tree,current);
            try(Cursor c=activity.getContentResolver().query(children,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE},null,null,null)){if(c!=null)while(c.moveToNext())if(segment.equals(c.getString(1))){found=c.getString(0);if(DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2)))parents.put(found,current);break;}}
            if(found==null)throw new java.io.IOException();current=found;
        }
        return DocumentsContract.buildDocumentUriUsingTree(loc.tree,current);
    }
    public WebResourceResponse serve(Uri url){
        if(!"appassets.androidplatform.net".equals(url.getHost())||!"https".equals(url.getScheme())||url.getPath()==null||!url.getPath().startsWith("/bank-import/"))return null;
        Uri source=files.get(url.getLastPathSegment());
        try{
            if(source==null)throw new java.io.IOException();String relative=url.getQueryParameter("sample");if(relative!=null)source=related(url.getLastPathSegment(),source,relative);
            java.io.InputStream input="file".equals(source.getScheme())?new java.io.FileInputStream(new File(source.getPath())):activity.getContentResolver().openInputStream(source);
            WebResourceResponse r=new WebResourceResponse("application/octet-stream",null,input);HashMap<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");r.setResponseHeaders(headers);return r;
        }catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",new HashMap<String,String>(),new java.io.ByteArrayInputStream(new byte[0]));}
    }
    private void error(String text){JSONObject o=new JSONObject();try{o.put("error",text);}catch(Exception ignored){}send(o,false);}
    private void send(JSONObject o,boolean cancelled){
        if(disposed.get())return;
        try{o.put("cancelled",cancelled);}catch(Exception ignored){}
        final String json=o.toString();activity.runOnUiThread(new Runnable(){@Override public void run(){web.evaluateJavascript("window.pupitreBankScan&&window.pupitreBankScan("+json+")",null);}});
    }
}


