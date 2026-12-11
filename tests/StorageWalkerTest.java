import fr.pupitre.atelier.StorageWalker;
import java.nio.file.*;
import java.io.*;
import java.util.*;
import java.util.zip.*;
public final class StorageWalkerTest {
 private static void check(boolean v,String m){if(!v)throw new AssertionError(m);}
 private static void largeZip(Path p,String name)throws Exception{
  ByteArrayOutputStream out=new ByteArrayOutputStream();try(ZipOutputStream z=new ZipOutputStream(out)){z.putNextEntry(new ZipEntry(name));z.write("fixture".getBytes("UTF-8"));z.closeEntry();}
  byte[] b=out.toByteArray();java.nio.ByteBuffer v=java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN);int e=b.length-22,cd=v.getInt(e+16),pad=600*1048576;v.putInt(e+16,cd+pad);
  try(RandomAccessFile f=new RandomAccessFile(p.toFile(),"rw")){f.write(b,0,cd);f.seek((long)cd+pad);f.write(b,cd,b.length-cd);}
 }
 public static void main(String[] args)throws Exception{
  Path temp=Files.createTempDirectory("pupitre-storage-test-"),one=Files.createDirectories(temp.resolve("internal")),two=Files.createDirectories(temp.resolve("sd"));
  Path docs=Files.createDirectories(one.resolve("Documents"));
  for(int i=0;i<6100;i++)Files.write(docs.resolve("irrelevant"+i+".txt"),new byte[0]);
  for(int i=0;i<300;i++)Files.write(docs.resolve("project"+i+".json"),"{}".getBytes("UTF-8"));
  Files.write(two.resolve("other.pupitre"),"{}".getBytes("UTF-8"));
  Files.write(two.resolve("library.nki"),new byte[0]);
  Path forbidden=Files.createDirectories(one.resolve("Android/data/another.app"));Files.write(forbidden.resolve("private.json"),new byte[0]);
  Path media=Files.createDirectories(one.resolve("Android/media/recorder"));Files.write(media.resolve("shared.json"),new byte[0]);
  Files.createSymbolicLink(docs.resolve("loop"),one);
  Path outside=Files.createDirectories(temp.resolve("outside"));Files.write(outside.resolve("secret.json"),new byte[0]);Files.createSymbolicLink(docs.resolve("escape"),outside);
  Files.createSymbolicLink(docs.resolve("linked.json"),outside.resolve("secret.json"));
  try(ZipOutputStream z=new ZipOutputStream(Files.newOutputStream(docs.resolve("bank.zip")))){z.putNextEntry(new ZipEntry("bank/pupitre-pack.json"));z.write("{}".getBytes());z.closeEntry();}
  try(ZipOutputStream z=new ZipOutputStream(Files.newOutputStream(docs.resolve("unrelated.zip")))){z.putNextEntry(new ZipEntry("document.txt"));z.write(1);z.closeEntry();}
  Files.write(docs.resolve("broken.zip"),"broken".getBytes());
  largeZip(docs.resolve("too-big.zip"),"instrument.sfz");
  largeZip(docs.resolve("large-decent.zip"),"instrument.dspreset");
  final List<String> found=new ArrayList<>();final long[] progress={0};
  StorageWalker.Stats stats=StorageWalker.walk(Arrays.asList(one.toFile(),two.toFile(),one.toFile()),new StorageWalker.Listener(){public boolean cancelled(){return false;}public void file(File f){found.add(f.getName());}public void progress(long n){progress[0]=n;}});
  check(found.size()==304&&found.contains("large-decent.zip"),"all 300 projects + SD + media + bank + large Decent, no duplicates "+found.size());check(stats.visited>6000,"old entry limit removed");check(progress[0]==stats.visited,"progress reaches final count");
  check(!found.contains("private.json")&&!found.contains("secret.json")&&!found.contains("linked.json"),"protected data and link escapes");
  check(stats.oversized==1&&stats.unrelatedArchives==1&&stats.unsupported==1&&stats.unreadable==1,"filter counters");
  final int[] count={0};StorageWalker.walk(Arrays.asList(one.toFile()),new StorageWalker.Listener(){public boolean cancelled(){return count[0]>=3;}public void file(File f){count[0]++;}public void progress(long n){}});check(count[0]==3,"cancellation");
  try(java.util.stream.Stream<Path> paths=Files.walk(temp)){paths.sorted(Comparator.reverseOrder()).forEach(p->{try{Files.delete(p);}catch(IOException e){throw new RuntimeException(e);}});}
  System.out.println("PASS traversal: "+stats.visited+" entries, 304 candidates across 2 volumes; 600 MiB Decent ZIP admitted, oversized SFZ refused, protected paths, cancellation");
 }
}


