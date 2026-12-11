package fr.pupitre.atelier;

import java.io.File;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Read-only traversal of mounted shared roots; independent of Android for tests. */
public final class StorageWalker {
    public interface Listener {
        boolean cancelled();
        void file(File file) throws Exception;
        void progress(long visited);
    }
    public static final class Stats {
        public long visited, unreadable, unrelatedArchives, oversized, unsupported;
    }
    public static boolean candidate(String name) {
        String n=name.toLowerCase(Locale.ROOT);
        return n.endsWith(".zip") || n.endsWith(".json") || n.endsWith(".pupitre") || n.endsWith(".sfz") || n.endsWith(".sf2") || n.endsWith(".dspreset") || n.endsWith(".dslibrary");
    }
    public static boolean unsupported(String name) {
        String n=name.toLowerCase(Locale.ROOT);
        return n.endsWith(".nki") || n.endsWith(".nkm") || n.endsWith(".dsproduct");
    }
    private static boolean within(File f, File root) {
        return f.equals(root) || f.getPath().startsWith(root.getPath()+File.separator);
    }
    private static boolean protectedPath(File f, List<File> roots) {
        for(File root:roots) for(String name:new String[]{"data","obb"})
            if(within(f,new File(root,"Android/"+name))) return true;
        return false;
    }
    public static Stats walk(List<File> roots, Listener listener) throws Exception {
        Stats stats=new Stats();List<File> canonicalRoots=new ArrayList<>();
        for(File root:roots) try {File f=root.getCanonicalFile();if(f.isDirectory()&&!canonicalRoots.contains(f))canonicalRoots.add(f);}catch(IOException | SecurityException ignored){stats.unreadable++;}
        ArrayDeque<File> dirs=new ArrayDeque<>(canonicalRoots);HashSet<String> seen=new HashSet<>();
        while(!dirs.isEmpty()&&!listener.cancelled()) {
            File dir=dirs.removeFirst();File canonical;
            try {canonical=dir.getCanonicalFile();}catch(IOException | SecurityException e){stats.unreadable++;continue;}
            boolean allowed=false;for(File root:canonicalRoots)if(within(canonical,root)){allowed=true;break;}
            if(!allowed||protectedPath(canonical,canonicalRoots)||!seen.add(canonical.getPath()))continue;
            File[] children;
            try{children=canonical.listFiles();}catch(SecurityException e){stats.unreadable++;continue;}
            if(children==null){stats.unreadable++;continue;}
            for(File f:children) {
                if(listener.cancelled())break;
                stats.visited++;if(stats.visited%500==0)listener.progress(stats.visited);
                // Ignore links (including loops and escapes) without touching their targets.
                try{if(!f.getAbsoluteFile().equals(f.getCanonicalFile()))continue;}catch(IOException | SecurityException e){stats.unreadable++;continue;}
                try{if(f.isDirectory()){dirs.addLast(f);continue;}if(!f.isFile())continue;}
                catch(SecurityException e){stats.unreadable++;continue;}
                if(unsupported(f.getName())){stats.unsupported++;continue;}
                if(!candidate(f.getName()))continue;
                try{if(!f.canRead()){stats.unreadable++;continue;}}catch(SecurityException e){stats.unreadable++;continue;}
                boolean zip=f.getName().toLowerCase(Locale.ROOT).endsWith(".zip")||f.getName().toLowerCase(Locale.ROOT).endsWith(".dslibrary");
                if(!zip&&f.length()>((f.getName().toLowerCase(Locale.ROOT).endsWith(".sf2")?400L:160L))*1048576L){stats.oversized++;continue;}
                if(zip) {
                    boolean pack=false,project=false,decent=false;
                    try(ZipFile archive=new ZipFile(f)) {
                        java.util.Enumeration<? extends ZipEntry> entries=archive.entries();
                        while(entries.hasMoreElements()) {
                            String name=entries.nextElement().getName();
                            if(name.toLowerCase(Locale.ROOT).endsWith(".dspreset"))decent=true;
                            if(name.equals("pupitre-pack.json")||name.endsWith("/pupitre-pack.json")||name.toLowerCase(Locale.ROOT).endsWith(".sfz")||name.toLowerCase(Locale.ROOT).endsWith(".dspreset"))pack=true;if(name.equals("pupitre-project.json")||name.endsWith("/pupitre-project.json"))project=true;
                        }
                    }catch(IOException | SecurityException e){stats.unreadable++;continue;}
                    if(!pack&&!project){stats.unrelatedArchives++;continue;}if(!decent&&f.length()>(project?1024L:400L)*1048576L){stats.oversized++;continue;}
                }
                listener.file(f);
            }
        }
        listener.progress(stats.visited);return stats;
    }
}


