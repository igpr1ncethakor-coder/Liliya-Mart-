package in.liliyamart.sms;
import android.app.*;
import android.content.*;
import android.os.*;
import android.telephony.SmsManager;
import android.util.Log;
import java.net.*;
import java.io.*;
import org.json.*;

public class SmsService extends Service {
 Handler h=new Handler(Looper.getMainLooper()); boolean active=true; String channel="liliya_sms";
 public void onCreate(){super.onCreate();NotificationChannel c=new NotificationChannel(channel,"Liliya SMS status",NotificationManager.IMPORTANCE_LOW);getSystemService(NotificationManager.class).createNotificationChannel(c);startForeground(8,notice("Test mode active"));}
 public int onStartCommand(Intent i,int f,int id){h.post(loop);return START_STICKY;}
 Runnable loop=new Runnable(){public void run(){if(!active)return;new Thread(()->poll()).start();h.postDelayed(this,30000);}};
 void poll(){try{
  android.content.SharedPreferences p=getSharedPreferences("liliya_sms",0);
  String u=p.getString("url",""),t=p.getString("token",""),own=p.getString("number","");
  if(!u.startsWith("https://")||t.length()<24||own.length()<10)return;
  HttpURLConnection c=(HttpURLConnection)new URL(u).openConnection();c.setRequestProperty("Authorization","Bearer "+t);c.setConnectTimeout(10000);c.setReadTimeout(10000);
  StringBuilder b=new StringBuilder();try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream()))){String s;while((s=r.readLine())!=null)b.append(s);}c.disconnect();
  JSONArray a=new JSONObject(b.toString()).optJSONArray("jobs");if(a==null)return;
  for(int x=0;x<a.length();x++){JSONObject j=a.getJSONObject(x);String to=j.optString("to"),msg=j.optString("message"),id=j.optString("id");
   if(!to.equals(own)||msg.isEmpty()||id.isEmpty())continue;
   SmsManager.getDefault().sendTextMessage(to,null,msg,null,null);ack(u,t,id);
   h.post(()->((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).notify(8,notice("Sent test SMS to "+to)));
  }
 }catch(Exception e){Log.e("LiliyaSMS","poll error",e);}}
 void ack(String u,String t,String id){try{HttpURLConnection c=(HttpURLConnection)new URL(u.replaceAll("/+$","")+"/ack").openConnection();c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Authorization","Bearer "+t);c.setRequestProperty("Content-Type","application/json");c.getOutputStream().write(new JSONObject().put("id",id).toString().getBytes("UTF-8"));c.getResponseCode();c.disconnect();}catch(Exception e){Log.e("LiliyaSMS","ack error",e);}}
 Notification notice(String s){return new Notification.Builder(this,channel).setContentTitle("Liliya SMS").setContentText(s).setSmallIcon(android.R.drawable.sym_action_email).setOngoing(true).build();}
 public void onDestroy(){active=false;h.removeCallbacks(loop);super.onDestroy();}
 public IBinder onBind(Intent i){return null;}
}
