package vn.datimt.records;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.*;
import java.util.*;

public final class Files extends ContentProvider {
    static final String AUTH="vn.datimt.records.files";
    static File root(Context ctx){return new File(ctx.getCacheDir(),"outbox");}
    static File create(Context ctx,String name) throws IOException{
        File dir=new File(root(ctx),UUID.randomUUID().toString());
        if(!dir.mkdirs() || name.contains("/") || name.contains("\\") || name.startsWith(".")) throw new IOException();
        File file=new File(dir,name);
        if(!file.createNewFile()) throw new IOException();
        return file;
    }
    static Uri uri(File file){
        return new Uri.Builder().scheme("content").authority(AUTH).appendPath(file.getParentFile().getName()).appendPath(file.getName()).build();
    }
    static void expire(Context ctx){
        File[] dirs=root(ctx).listFiles();
        if(dirs!=null) for(File dir:dirs) if(System.currentTimeMillis()-dir.lastModified()>86400000L){
            File[] files=dir.listFiles();
            if(files!=null) for(File f:files) f.delete();
            dir.delete();
        }
    }
    private File resolve(Uri uri){
        List<String> parts=uri.getPathSegments();
        if(!AUTH.equals(uri.getAuthority()) || parts.size()!=2 || !parts.get(0).matches("[a-f0-9-]{36}")) throw new SecurityException();
        String name=parts.get(1);
        if(name.contains("/") || name.contains("\\") || name.startsWith(".")) throw new SecurityException();
        File file=new File(new File(root(getContext()),parts.get(0)),name);
        if(!file.isFile()) throw new SecurityException();
        return file;
    }
    public boolean onCreate(){return true;}
    public String getType(Uri u){
        String n=resolve(u).getName();
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(n.substring(n.lastIndexOf('.')+1));
    }
    public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException{
        File f=resolve(u);
        if(!mode.equals("r") && !f.getName().equals("camera.jpg")) throw new SecurityException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
    }
    public Cursor query(Uri u,String[] cols,String filter,String[] args,String order){
        File f=resolve(u);
        if(cols==null) cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor result=new MatrixCursor(cols);
        MatrixCursor.RowBuilder row=result.newRow();
        for(String col:cols){
            if(col.equals(OpenableColumns.DISPLAY_NAME)) row.add(f.getName());
            else if(col.equals(OpenableColumns.SIZE)) row.add(f.length());
            else row.add(null);
        }
        return result;
    }
    public int delete(Uri u,String f,String[] a){throw new UnsupportedOperationException();}
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues v,String f,String[] a){throw new UnsupportedOperationException();}
}
