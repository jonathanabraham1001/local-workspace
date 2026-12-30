$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
Add-Type -TypeDefinition @"
using System;
using System.Threading.Tasks;
using System.Collections.Concurrent;
using System.IO;
public static class PilotPipe {
 public static ConcurrentQueue<string> Lines=new ConcurrentQueue<string>();
 public static void Start(){
  Task.Run(()=>{try{var r=new StreamReader(Console.OpenStandardInput(),System.Text.Encoding.UTF8); string line;while((line=r.ReadLine())!=null)Lines.Enqueue(line);}finally{Lines.Enqueue("exit");}});
 }
}
"@
[xml]$x=@"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" Title="Ally Pilot" AllowsTransparency="True" Background="Transparent" WindowStyle="None" ResizeMode="NoResize" Topmost="True" ShowInTaskbar="False" ShowActivated="False" SizeToContent="WidthAndHeight" FontFamily="Segoe UI" Foreground="White">
<Window.Resources>
<Style TargetType="Button"><Setter Property="Cursor" Value="Hand"/><Setter Property="Foreground" Value="#F7FAFC"/><Setter Property="Background" Value="#36383F"/><Setter Property="Padding" Value="10,6"/><Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button"><Border x:Name="box" CornerRadius="14" Padding="{TemplateBinding Padding}" Background="{TemplateBinding Background}"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border><ControlTemplate.Triggers><Trigger Property="IsMouseOver" Value="True"><Setter TargetName="box" Property="Opacity" Value="0.78"/></Trigger></ControlTemplate.Triggers></ControlTemplate></Setter.Value></Setter></Style>
</Window.Resources>
<StackPanel Margin="6">
<Grid Name="Orb" Width="59" Height="56" Cursor="Hand" Background="Transparent" ToolTip="Ally Pilot · Click to type or drag to move" RenderTransformOrigin="0.5,0.5">
<Grid.RenderTransform><ScaleTransform ScaleX="1" ScaleY="1"/></Grid.RenderTransform>
<Path Width="54" Height="53" Stretch="Fill" Stroke="#C9FFE6" StrokeThickness="0.8" Data="M 29,4 C 35,-1 46,3 47,13 C 56,15 60,26 53,33 C 57,44 48,51 40,50 C 34,59 23,59 18,51 C 8,53 2,45 5,36 C -3,29 0,17 10,15 C 11,5 20,0 29,4 Z">
<Path.Fill><RadialGradientBrush Center=".52,.57" GradientOrigin=".52,.57" RadiusX=".59" RadiusY=".64"><GradientStop Offset="0" Color="#269E74"/><GradientStop Offset=".49" Color="#66D6A3"/><GradientStop Offset=".82" Color="#AFF4D0"/><GradientStop Offset="1" Color="#E8FFF2"/></RadialGradientBrush></Path.Fill>
<Path.Effect><DropShadowEffect BlurRadius="7" ShadowDepth="2" Opacity=".4"/></Path.Effect></Path>
<Path Data="M 2,6 Q 0,1 5,2 L 18,6 Q 23,8 18,11 L 13,13 L 11,18 Q 8,23 6,18 Z" Fill="#0A4533" Width="19" Height="19" Stretch="Fill"/>
</Grid>
<Border Name="Pill" CornerRadius="16" Padding="11,5,6,5" Background="#F33A393E" HorizontalAlignment="Center" Margin="0,-2,0,3"><StackPanel Orientation="Horizontal">
<TextBlock Name="State" FontSize="12" FontWeight="SemiBold" VerticalAlignment="Center" Text="Listening" Margin="0,0,8,0"/>
<Button Name="Stop" AutomationProperties.Name="Stop Pilot" Background="#FAFAFC" Padding="0" Width="17" Height="17" ToolTip="Stop"><Border CornerRadius="1.5" Background="#343339" Width="7" Height="7"/></Button>
</StackPanel></Border>
<Border Name="Note" Background="#E2101012" HorizontalAlignment="Center" MaxWidth="255" Padding="11,7" CornerRadius="13" Margin="0,3" Visibility="Collapsed"><TextBlock Name="Notice" Foreground="#FFFFFF" TextWrapping="Wrap" FontSize="13"/></Border>
<Border Name="Card" Visibility="Collapsed" Width="322" Padding="14" CornerRadius="20" Background="#FC1D1D20" BorderBrush="#49494D" BorderThickness="1" Margin="0,5,0,0">
<StackPanel>
<DockPanel><Button Name="Close" DockPanel.Dock="Right" Padding="8,2" Content="×" ToolTip="Close Pilot"/><TextBlock FontSize="14" FontWeight="SemiBold" VerticalAlignment="Center" Text="Ally Pilot"/></DockPanel>
<ScrollViewer MaxHeight="172" VerticalScrollBarVisibility="Auto"><TextBlock Name="Reply" TextWrapping="Wrap" Foreground="#E3E7EF" FontSize="13" Margin="0,10,0,10"/></ScrollViewer>
<Button Name="Files" Visibility="Collapsed" Content="Show video and scene in folder" Margin="0,0,0,8"/>
<TextBox Name="Input" MaxLength="1500" Background="#2C2D31" Foreground="White" CaretBrush="White" BorderThickness="0" Padding="10" TextWrapping="Wrap" MaxHeight="96" VerticalScrollBarVisibility="Auto" FontSize="14" ToolTip="Type a message and press Enter" AutomationProperties.Name="Message Ally"/>
<StackPanel Orientation="Horizontal" Margin="0,10,0,0">
<Button Name="Mic" Content="Speak" Margin="0,0,5,0"/><Button Name="Tools" Content="MP4" Margin="0,0,5,0"/><Button Name="Send" Background="#255748" Content="Send"/><Button Name="Approve" Background="#137A58" Margin="5,0,0,0" Content="Approve" Visibility="Collapsed"/>
</StackPanel></StackPanel></Border>
</StackPanel></Window>
"@
$win=[Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $x))
foreach($name in 'Note','Notice','Card','Orb','Pill','State','Input','Reply','Stop','Close','Send','Files','Approve','Tools','Mic'){Set-Variable -Name ("ui"+$name) -Value $win.FindName($name)}
$work=[Windows.SystemParameters]::WorkArea
$win.Left=$work.Right-164
$win.Top=$work.Top+64
function Emit-PilotEvent($op,$text=''){
 [Console]::Out.WriteLine((@{op=$op;text=$text}|ConvertTo-Json -Compress));[Console]::Out.Flush()
}
function Show-PilotCard($open){
 $center=$win.Left+$win.ActualWidth/2
 $uiCard.Visibility=if($open){'Visible'}else{'Collapsed'}
 $win.UpdateLayout()
 $win.Left=[math]::Max($work.Left,[math]::Min($work.Right-$win.ActualWidth,$center-$win.ActualWidth/2))
 $win.Top=[math]::Max($work.Top,[math]::Min($work.Bottom-$win.ActualHeight,$win.Top))
 if($open){[void]$win.Activate();[void]$uiInput.Focus()}
}
$uiOrb.Add_MouseLeftButtonDown({$script:pt=$_.GetPosition($uiOrb);$script:dragged=$false})
$uiOrb.Add_MouseMove({if($_.LeftButton -eq 'Pressed' -and $script:pt -and !$script:dragged){$delta=$_.GetPosition($uiOrb)-$script:pt;if($delta.Length -gt 4){$script:dragged=$true;$win.DragMove()}}})
$uiOrb.Add_MouseLeftButtonUp({if(!$script:dragged){Show-PilotCard ($uiCard.Visibility -ne 'Visible')};$script:pt=$null})
$uiState.Add_MouseLeftButtonUp({Show-PilotCard ($uiCard.Visibility -ne 'Visible')})
$uiClose.Add_Click({$win.Close()})
$uiStop.Add_Click({Emit-PilotEvent 'stop';$win.Close()})
$uiMic.Add_Click({Emit-PilotEvent 'speak'})
$uiFiles.Add_Click({Emit-PilotEvent 'files'})
$uiTools.Add_Click({Emit-PilotEvent 'tools'})
$uiApprove.Add_Click({$uiApprove.Visibility='Collapsed';Emit-PilotEvent 'approve' $script:token})
function Send-MessageToPilot {if($uiInput.Text.Trim()){Emit-PilotEvent 'send' $uiInput.Text.Trim();$uiInput.Clear()}}
$uiSend.Add_Click({Send-MessageToPilot})
$uiInput.Add_PreviewKeyDown({if($_.Key -eq 'Return'){$_.Handled=$true;Send-MessageToPilot}})
$uiInput.Add_TextChanged({if($uiInput.Text.Length -gt 0 -and !$script:typing){$script:typing=$true;Emit-PilotEvent 'typing'};if(!$uiInput.Text){$script:typing=$false}})
$win.Add_KeyDown({if($_.Key -eq 'Escape'){$win.Close()}})
$win.Add_Closed({Emit-PilotEvent 'closed'})

Add-Type -AssemblyName System.Windows.Forms
$script:movement=$null
$script:noteUntil=[datetime]::MinValue
function Move-PilotPointer($m){
 $p=[Windows.Forms.Cursor]::Position
 $b=[Windows.Forms.Screen]::FromPoint($p).Bounds
 $x=$p.X;$y=$p.Y
 $dx=[int]$m.amount
 switch($m.direction){
  'left' {$x-=$dx}
  'right' {$x+=$dx}
  'up' {$y-=$dx}
  'down' {$y+=$dx}
  'point' {$x=[int]$m.x;$y=[int]$m.y}
  default {$x=$b.Left+[int]($b.Width/2);$y=$b.Top+[int]($b.Height/2)}
 }
 $x=[math]::Min($b.Right-2,[math]::Max($b.Left+1,[int]$x))
 $y=[math]::Min($b.Bottom-2,[math]::Max($b.Top+1,[int]$y))
 $script:movement=@{x=$x;y=$y;p=$p;last=$p;start=[datetime]::UtcNow;demo=($m.direction -eq 'demo')}
}
[xml]$haloXml=@"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="Pilot pointer" Width="76" Height="76" WindowStyle="None" ResizeMode="NoResize" Background="{x:Null}" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" AllowsTransparency="True" Topmost="True" ShowActivated="False" ShowInTaskbar="False" Focusable="False" IsHitTestVisible="False">
<Canvas><Ellipse Canvas.Left="8" Canvas.Top="8" Width="60" Height="60" Stroke="#4025EB94" StrokeThickness="8"/><Ellipse Canvas.Left="13" Canvas.Top="13" Width="50" Height="50" Stroke="#9024D988" StrokeThickness="4"/><Ellipse Canvas.Left="17" Canvas.Top="17" Width="42" Height="42" Stroke="#52FFAE" StrokeThickness="2"/><Path Data="M40,40 L43,68 50,61 56,74 63,70 57,58 70,57 Z" Fill="#00EC74" Stroke="#006332" StrokeThickness="2" StrokeLineJoin="Round"/></Canvas></Window>
"@
$halo=[Windows.Markup.XamlReader]::Load((New-Object Xml.XmlNodeReader $haloXml))
$motion=New-Object Windows.Threading.DispatcherTimer
$motion.Interval=[TimeSpan]::FromMilliseconds(16)
$motion.Add_Tick({
 if($script:movement -or $script:driving){
 $point=[Windows.Forms.Cursor]::Position
 $scaleXY=[Windows.PresentationSource]::FromVisual($win).CompositionTarget.TransformFromDevice
 $halo.Left=$point.X*$scaleXY.M11-38;$halo.Top=$point.Y*$scaleXY.M22-38
 if(!$halo.IsVisible){$halo.Show()}
 }elseif($halo.IsVisible){$halo.Hide()}
 $m=$script:movement
 if(!$m){return}
 $here=[Windows.Forms.Cursor]::Position
 if([math]::Abs($here.X-$m.last.X)+[math]::Abs($here.Y-$m.last.Y) -gt 7){
  $script:movement=$null;Emit-PilotEvent 'moved' 'Stopped because you moved the mouse.';return
 }
 $time=([datetime]::UtcNow-$m.start).TotalMilliseconds
 $v=[math]::Min(1.0,$time/850.0);$ease=$v*$v*(3-2*$v)
 $px=$m.p.X+($m.x-$m.p.X)*$ease;$py=$m.p.Y+($m.y-$m.p.Y)*$ease
 $done=$v -ge 1
 if($m.demo -and $done){
  $u=[math]::Min(1.0,($time-850)/1300)
  $px+=125*[math]::Sin(2*[math]::PI*$u)
  $py+=68*[math]::Sin(4*[math]::PI*$u);$done=$u -ge 1
 }
 $point=New-Object Drawing.Point([int]$px,[int]$py)
 [Windows.Forms.Cursor]::Position=$point
 $m.last=[Windows.Forms.Cursor]::Position
 if($done){
  $script:movement=$null
  if($m.last.X -eq $m.x -and $m.last.Y -eq $m.y){Emit-PilotEvent 'moved' ("Pointer at "+$m.x+", "+$m.y+".")}
  else{Emit-PilotEvent 'moved' 'Windows blocked the cursor move.'}
 }
})
$motion.Start()

[PilotPipe]::Start()
$timer=New-Object Windows.Threading.DispatcherTimer
$timer.Interval=[TimeSpan]::FromMilliseconds(95)
$timer.Add_Tick({
 $line=''
 while([PilotPipe]::Lines.TryDequeue([ref]$line)){
  if($line -eq 'exit'){$win.Close();return}
  $msg=$line|ConvertFrom-Json
  if($msg.close){$win.Close();return}
  $script:driving=$msg.driving
  if($msg.motion){Move-PilotPointer $msg.motion}
  if($msg.cancelMotion){$script:movement=$null}
  if($msg.note -and $uiCard.Visibility -ne 'Visible'){
   $uiNotice.Text=$msg.note;$uiNote.Visibility='Visible'
   $script:noteUntil=[datetime]::Now.AddSeconds(8)
   $win.UpdateLayout()
   if($win.Left+$win.ActualWidth -gt $work.Right){$win.Left=$work.Right-$win.ActualWidth-8}
   if($win.Top+$win.ActualHeight -gt $work.Bottom){$win.Top=$work.Bottom-$win.ActualHeight-8}
  }
  $uiMic.Background=if($msg.mic){"#087945"}else{"#38383F"}
  $uiMic.Content=if($msg.mic){"Mic on"}else{"Speak"}
  $uiPill.Background=if($msg.status -eq "Hearing you"){"#0D965F"}elseif($msg.mic){"#08623F"}else{"#F33A393E"}
  if($msg.draft){$uiInput.Text=$msg.draft}
  $uiState.Text=$msg.status
  if($msg.status -eq "Working" -and $msg.activity){$uiState.Text=$msg.activity}
  $uiReply.Text=$msg.detail
  $uiPill.ToolTip=$msg.detail
  $uiOrb.ToolTip=if($msg.caption){$msg.caption}else{'Ally Pilot · Click to type or drag to move'}
  $uiFiles.Visibility=if($msg.files){'Visible'}else{'Collapsed'}
  $uiApprove.Visibility=if($msg.token){'Visible'}else{'Collapsed'}
  if(($msg.token -and $msg.token -ne $script:token) -or $msg.expand){Show-PilotCard $true}
  $script:token=$msg.token
 }
 if([datetime]::Now -gt $script:noteUntil -or $uiCard.Visibility -eq "Visible"){$uiNote.Visibility="Collapsed"}
 $scale=if($uiState.Text -match 'Listening|Working'){.96+.04*[math]::Sin([DateTime]::Now.TimeOfDay.TotalSeconds*4)}else{1}
 $uiOrb.RenderTransform.ScaleX=$scale;$uiOrb.RenderTransform.ScaleY=$scale
})
$timer.Start()
$win.Add_ContentRendered({Emit-PilotEvent 'ready'})
[void]$win.ShowDialog()
$halo.Close()
$timer.Stop()

