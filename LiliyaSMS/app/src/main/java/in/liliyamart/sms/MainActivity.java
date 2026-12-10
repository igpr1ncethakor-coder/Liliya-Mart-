package in.liliyamart.sms;
import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.view.*;
import android.widget.*;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

public class MainActivity extends Activity {
 EditText endpoint, token, number; TextView status;
 public void onCreate(Bundle b) { super.onCreate(b);
  LinearLayout l=new LinearLayout(this); l.setOrientation(1); l.setPadding(28,32,28,24);
  TextView title=new TextView(this); title.setText("Liliya SMS • TEST MODE"); title.setTextSize(24); l.addView(title);
  endpoint=field(l,"Supabase function URL"); token=field(l,"Device token"); number=field(l,"Your test number (+91...)");
  Button start=new Button(this); start.setText("Save and start service"); l.addView(start);
  Button stop=new Button(this); stop.setText("Stop service"); l.addView(stop);
  status=new TextView(this); l.addView(status); setContentView(l);
  start.setOnClickListener(v->{ getPreferences(0).edit().putString("url",endpoint.getText().toString().trim()).putString("token",token.getText().toString().trim()).putString("number",number.getText().toString().trim()).apply();
   if(ContextCompat.checkSelfPermission(this,Manifest.permission.SEND_SMS)!=PackageManager.PERMISSION_GRANTED){ActivityCompat.requestPermissions(this,new String[]{Manifest.permission.SEND_SMS},2);return;}
   if(Build.VERSION.SDK_INT>=33 && ContextCompat.checkSelfPermission(this,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){ActivityCompat.requestPermissions(this,new String[]{Manifest.permission.POST_NOTIFICATIONS},3);return;}
   startIt();
  });
  stop.setOnClickListener(v->{stopService(new Intent(this,SmsService.class));status.setText("Stopped");});
 }
 EditText field(LinearLayout l,String hint){EditText e=new EditText(this);e.setHint(hint);l.addView(e);return e;}
 void startIt(){startForegroundService(new Intent(this,SmsService.class));status.setText("Test service started. Keep notification enabled.");}
 public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED){if(r==2&&Build.VERSION.SDK_INT>=33)ActivityCompat.requestPermissions(this,new String[]{Manifest.permission.POST_NOTIFICATIONS},3);else startIt();}else status.setText("Permission required.");}
}
