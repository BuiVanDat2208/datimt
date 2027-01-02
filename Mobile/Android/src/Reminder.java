package vn.datimt.records;

import android.app.*;
import android.content.*;
import android.os.Build;
import java.util.Map;
import org.json.*;

// Only opaque identifiers and deadlines are kept on the phone.
public final class Reminder extends BroadcastReceiver {
    private static final String CHANNEL="imt_returns";
    private static final String SPOKEN="imt_returns_voice";
    private static final long DAY=86400000L;
    static SharedPreferences prefs(Context c){
        return c.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
    }
    private static PendingIntent pending(Context c, String id){
        Intent i=new Intent(c,Reminder.class).setAction(CHANNEL+"."+id).putExtra("id",id);
        return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private static void plan(Context c, String id, long when){
        AlarmManager a=c.getSystemService(AlarmManager.class);
        a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,Math.max(System.currentTimeMillis()+3000,when),pending(c,id));
    }
    static void sync(Activity c,JSONObject body) throws JSONException {
        JSONArray rows=body.getJSONArray("rows");
        if(rows.length()>400) return;
        SharedPreferences p=prefs(c);
        NotificationManager notifications=c.getSystemService(NotificationManager.class);
        channel(c);
        java.util.HashMap<String,Long> next=new java.util.HashMap<>();
        for(int n=0;n<rows.length();n++){
            JSONObject r=rows.getJSONObject(n);
            String id=r.getString("id");
            long due=r.getLong("due");
            if(id.matches("[a-f0-9]{24}") && due>0)next.put(id,due);
        }
        SharedPreferences.Editor e=p.edit();
        for(String id:p.getAll().keySet()){
            if(next.containsKey(id))continue;
            c.getSystemService(AlarmManager.class).cancel(pending(c,id));
            notifications.cancel(id,1);
            e.remove(id);
        }
        for(Map.Entry<String,Long> r:next.entrySet()){
            String id=r.getKey();
            long due=r.getValue();
            if(p.getLong(id,0)==due)continue;
            plan(c,id,due);
            e.putLong(id,due);
        }
        e.apply();
        if(body.optBoolean("ask") && !next.isEmpty()){
            if(Build.VERSION.SDK_INT>=33 && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)
                c.requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},38);
            else android.widget.Toast.makeText(c,notifications.areNotificationsEnabled()?"Đã đặt lịch nhắc trả.":"Hãy bật thông báo trong Cài đặt.",android.widget.Toast.LENGTH_LONG).show();
        }
    }
    @Override public void onReceive(Context c,Intent intent){
        SharedPreferences p=prefs(c);
        if(Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())){
            for(String id:p.getAll().keySet())plan(c,id,p.getLong(id,0));
            return;
        }
        String id=intent.getStringExtra("id");
        if(id==null)return;
        if("imt.silence".equals(intent.getAction())){
            c.getSystemService(NotificationManager.class).cancel(id,1);
            return;
        }
        if(!p.contains(id))return;
        long due=p.getLong(id,0), now=System.currentTimeMillis();
        if(due>now){plan(c,id,due);return;}
        plan(c,id,now+DAY);
        display(c,id,false);
    }
    private static void channel(Context c){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=new NotificationChannel(SPOKEN,"Quá hạn trả đồ · Giọng nói",NotificationManager.IMPORTANCE_HIGH);
        android.media.AudioAttributes attributes=new android.media.AudioAttributes.Builder()
            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH)
            .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_EVENT).build();
        ch.setSound(android.net.Uri.parse("android.resource://"+c.getPackageName()+"/raw/imt_return"),attributes);
        ch.setVibrationPattern(new long[]{0,650,140,620,180,540,180,650,140,620,160,520});
        ch.setDescription("Thông báo đến hạn trả vật dụng của IMT Management");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }
    static void settings(Activity c){
        channel(c);
        Intent intent=new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,c.getPackageName());
        if(c.getSystemService(NotificationManager.class).areNotificationsEnabled()){
            intent.setAction(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_CHANNEL_ID,SPOKEN);
        }
        try{c.startActivity(intent);}catch(ActivityNotFoundException e){
            c.startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:"+c.getPackageName())));
        }
    }
    static void test(Main c){
        channel(c);
        if(Build.VERSION.SDK_INT>=33 && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
            c.requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},39);
            return;
        }
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled()||nm.getNotificationChannel(SPOKEN).getImportance()<NotificationManager.IMPORTANCE_HIGH)
            c.note("Trong Cài đặt thông báo, chọn Quá hạn trả đồ · Giọng nói và bật Hiển thị nổi.");
        display(c,"preview",true);
    }
    static void display(Context c,String id,boolean test){
        channel(c);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled())return;
        PendingIntent open=PendingIntent.getActivity(c,test?2:1,new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("stock",true),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        String text=test?"Thử nhắc trả đồ về kho · Chạm để mở Kho.":"Trả đồ về kho. Chạm để mở phiếu mượn.";
        PendingIntent silence=PendingIntent.getBroadcast(c,0,new Intent(c,Reminder.class)
            .setAction("imt.silence").setData(android.net.Uri.parse("imt://stop/"+id)).putExtra("id",id),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification notice=new Notification.Builder(c,SPOKEN)
            .setSmallIcon(R.drawable.imt_status)
            .setLargeIcon(android.graphics.drawable.Icon.createWithResource(c,R.drawable.icon))
            .setColor(0xff1646bd)
            .setCategory(Notification.CATEGORY_ALARM)
            .setShowWhen(true)
            .setContentTitle(test?"IMT Management":"Quá hạn trả đồ")
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"Tắt lượt này",silence).build())
            .setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build();
        nm.notify(id,1,notice);
    }
}
