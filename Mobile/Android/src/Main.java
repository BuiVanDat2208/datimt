package vn.datimt.records;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.net.URLDecoder;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

public final class Main extends Activity {
    static final String HOST="datimt-scan-v2.onrender.com", HOME="https://"+HOST+"/";
    static final int OPEN=1, SAVE=2, GRANTS=Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION;
    WebView web;
    GeolocationPermissions.Callback gps;
    String gpsOrigin;
    boolean hasLocation(){
        return checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED;
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results){
        super.onRequestPermissionsResult(code,perms,results);
        if(code==39){
            if(getSystemService(NotificationManager.class).areNotificationsEnabled()) Reminder.test(this);
            else note("Chưa được cấp quyền. Hãy mở Cài đặt thông báo.");
        }
        if(code==38){
            if(!getSystemService(NotificationManager.class).areNotificationsEnabled()) note("Chưa bật thông báo. Hãy bật trong Cài đặt.");
            else note("Đã bật nhắc trả đồ.");
        }
        if(code==37 && gps!=null){
            String current=web.getUrl();
            gps.invoke(gpsOrigin,current!=null && trusted(Uri.parse(current)) && hasLocation(),false);
            gps=null;gpsOrigin=null;
        }
    }
    ValueCallback<Uri[]> pending;
    File camera, saving;
    boolean exporting, multiple;
    boolean trusted(Uri u){
        return u!=null && "https".equals(u.getScheme()) && HOST.equals(u.getEncodedAuthority());
    }
    void note(String txt){ runOnUiThread(()->Toast.makeText(this,txt,Toast.LENGTH_LONG).show()); }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        Files.expire(this);
        web=new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        web.requestApplyInsets();
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                return !trusted(r.getUrl());
            }
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(trusted(r.getUrl())) return null;
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError error){
                if(r.isForMainFrame() && !isFinishing()) new AlertDialog.Builder(Main.this)
                    .setTitle("Chưa kết nối được IMT Management").setMessage("Kiểm tra kết nối Internet và thử lại.")
                    .setPositiveButton("Thử lại",(d,x)->web.loadUrl(HOME)).setNegativeButton("Đóng",(d,x)->finish()).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
                if(origin==null || !trusted(Uri.parse(origin)) || gps!=null){
                    cb.invoke(origin,false,false);return;
                }
                if(hasLocation()){cb.invoke(origin,true,false);return;}
                gps=cb;gpsOrigin=origin;
                requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,android.Manifest.permission.ACCESS_COARSE_LOCATION},37);
            }
            @Override public void onGeolocationPermissionsHidePrompt(){
                gps=null;gpsOrigin=null;
            }
            public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(pending!=null || !trusted(Uri.parse(v.getUrl()))) return false;
                multiple=params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE;
                pending=cb;
                try{
                    Intent req;
                    if(params.isCaptureEnabled()){
                        camera=Files.create(Main.this,"camera.jpg");
                        Uri uri=Files.uri(camera);
                        req=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,uri).addFlags(GRANTS);
                        req.setClipData(ClipData.newRawUri("IMT Management",uri));
                    }else{
                        req=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
                    }
                    startActivityForResult(req,OPEN);
                }catch(Exception ex){
                    pending=null; camera=null; cb.onReceiveValue(null);
                    note("Không mở được máy ảnh hoặc trình chọn tệp. Hãy chọn ảnh đã lưu.");
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"DatIMTNative");
        web.loadUrl(getIntent().getBooleanExtra("stock",false)?HOME+"?stock=1":HOME);
    }
    class Bridge {
        @JavascriptInterface public void reminders(String payload){
            if(payload==null || payload.length()>48000)return;
            runOnUiThread(()->{
                if(isFinishing() || web.getUrl()==null || !trusted(Uri.parse(web.getUrl())))return;
                try { Reminder.sync(Main.this,new JSONObject(payload)); }
                catch(Exception e){note("Không thể đặt lịch nhắc. Mở Kho để thử lại.");}
            });
        }
        @JavascriptInterface public void alerts(String action){
            runOnUiThread(()->{
                if(isFinishing() || web.getUrl()==null || !trusted(Uri.parse(web.getUrl())))return;
                if("settings".equals(action))Reminder.settings(Main.this);
                else if("test".equals(action))Reminder.test(Main.this);
            });
        }
        @JavascriptInterface public boolean projectReports(){return true;}
        @JavascriptInterface public void exportDocument(String payload){
            runOnUiThread(()->{
                if(isFinishing() || exporting || saving!=null || web.getUrl()==null || !trusted(Uri.parse(web.getUrl()))) return;
                try{
                    JSONObject j=new JSONObject(payload);
                    String id=j.getString("doc");
                    if(!id.matches("[a-f0-9]{24}")) return;
                    String url=HOME+"api/docs/"+id+"/download?original="+j.getBoolean("original");
                    String format=j.optString("report","");
                    if(!format.isEmpty() && !"xlsx".equals(format) && !"pdf".equals(format))return;
                    final String target=format.isEmpty()?url:HOME+"api/project-reports/"+id+"/"+format;
                    String cookie=CookieManager.getInstance().getCookie(target);
                    boolean share=j.getBoolean("share");
                    exporting=true;
                    new Thread(()->download(target,cookie,share)).start();
                }catch(Exception ex){note("Không thể xuất biên bản.");}
            });
        }
    }
    void copy(InputStream from,OutputStream to) throws IOException{
        try(InputStream in=from; OutputStream out=to){
            byte[] buf=new byte[32768];
            int count,total=0;
            while((count=in.read(buf))!=-1){
                if((total+=count)>64*1024*1024) throw new IOException();
                out.write(buf,0,count);
            }
        }
    }
    void download(String url,String cookie,boolean share){
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(url).openConnection();
            c.setConnectTimeout(30000); c.setReadTimeout(75000);
            c.setInstanceFollowRedirects(false); c.setUseCaches(false);
            c.setRequestProperty("Cookie",cookie);
            if(c.getResponseCode()!=200) throw new IOException();
            String name=URLDecoder.decode(c.getHeaderField("Content-Disposition").split("UTF-8''",2)[1],"UTF-8");
            if(!name.matches(".*\\.(xlsx|docx|pdf)")) throw new IOException();
            String mime=c.getContentType();
            if(name.length()>55 || name.startsWith(".")) name="IMT Management"+name.substring(name.lastIndexOf('.'));
            File f=Files.create(this,name);
            copy(c.getInputStream(),new FileOutputStream(f));
            runOnUiThread(()->{
                exporting=false;
                if(isFinishing() || isDestroyed()) return;
                try{
                    if(share){
                        Uri u=Files.uri(f);
                        Intent send=new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM,u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        send.setClipData(ClipData.newRawUri("IMT Management",u));
                        startActivity(Intent.createChooser(send,"Chia sẻ biên bản"));
                    }else{
                        saving=f;
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,f.getName()),SAVE);
                    }
                }catch(Exception ex){saving=null;note("Chưa có ứng dụng phù hợp.");}
            });
        }catch(Exception ex){
            runOnUiThread(()->exporting=false);
            note("Không tải được tệp. Hãy kiểm tra mạng và phiên đăng nhập.");
        }finally{if(c!=null)c.disconnect();}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        Uri u=result==RESULT_OK && data!=null?data.getData():null;
        if(u!=null && (!"content".equals(u.getScheme()) || Files.AUTH.equals(u.getAuthority()))) u=null;
        if(request==OPEN && pending!=null){
            if(camera!=null){
                u=Files.uri(camera);revokeUriPermission(u,GRANTS);
                if(result!=RESULT_OK || camera.length()==0) u=null;
                camera=null;
            }
            ValueCallback<Uri[]> cb=pending;pending=null;
            if(multiple && result==RESULT_OK && data!=null && data.getClipData()!=null){
                ClipData clips=data.getClipData();
                java.util.ArrayList<Uri> files=new java.util.ArrayList<>();
                for(int i=0;i<clips.getItemCount();i++){
                    Uri item=clips.getItemAt(i).getUri();
                    if(item!=null && "content".equals(item.getScheme()) && !Files.AUTH.equals(item.getAuthority()))files.add(item);
                }
                cb.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));
            }else cb.onReceiveValue(u==null?null:new Uri[]{u});
        }
        if(request==SAVE && saving!=null){
            File src=saving;saving=null;
            final Uri target=u;
            if(target!=null)new Thread(()->{
                try{
                    copy(new FileInputStream(src),getContentResolver().openOutputStream(target,"wt"));
                    note("Đã lưu biên bản.");
                }catch(Exception ex){note("Không lưu được tệp.");}
            }).start();
        }
    }
    @Override public void onBackPressed(){
        if(web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onStop(){CookieManager.getInstance().flush();super.onStop();}
    @Override protected void onDestroy(){
        if(pending!=null)pending.onReceiveValue(null);
        web.removeJavascriptInterface("DatIMTNative");
        web.destroy();super.onDestroy();
    }
}
