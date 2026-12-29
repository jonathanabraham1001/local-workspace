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
<Path Width="54" Height="53" Stretch="Fill" Stroke="#D9EDFF" StrokeThickness="0.8" Data="M 29,4 C 35,-1 46,3 47,13 C 56,15 60,26 53,33 C 57,44 48,51 40,50 C 34,59 23,59 18,51 C 8,53 2,45 5,36 C -3,29 0,17 10,15 C 11,5 20,0 29,4 Z">
<Path.Fill><RadialGradientBrush Center=".52,.57" GradientOrigin=".52,.57" RadiusX=".59" RadiusY=".64"><GradientStop Offset="0" Color="#6088B4"/><GradientStop Offset=".49" Color="#92B4DA"/><GradientStop Offset=".82" Color="#CDE6FC"/><GradientStop Offset="1" Color="#FBFFFF"/></RadialGradientBrush></Path.Fill>
<Path.Effect><DropShadowEffect BlurRadius="7" ShadowDepth="2" Opacity=".4"/></Path.Effect></Path>
<Path Data="M 2,6 Q 0,1 5,2 L 18,6 Q 23,8 18,11 L 13,13 L 11,18 Q 8,23 6,18 Z" Fill="#26374D" Width="19" Height="19" Stretch="Fill"/>
</Grid>
<Border Name="Pill" CornerRadius="16" Padding="11,5,6,5" Background="#F33A393E" HorizontalAlignment="Center" Margin="0,-2,0,3"><StackPanel Orientation="Horizontal">
<TextBlock Name="State" FontSize="12" FontWeight="SemiBold" VerticalAlignment="Center" Text="Listening" Margin="0,0,8,0"/>
<Button Name="Stop" AutomationProperties.Name="Stop Pilot" Background="#FAFAFC" Padding="0" Width="17" Height="17" ToolTip="Stop"><Border CornerRadius="1.5" Background="#343339" Width="7" Height="7"/></Button>
</StackPanel></Border>
<Border Name="Card" Visibility="Collapsed" Width="322" Padding="14" CornerRadius="20" Background="#FC1D1D20" BorderBrush="#49494D" BorderThickness="1" Margin="0,5,0,0">
<StackPanel>
<DockPanel><Button Name="Close" DockPanel.Dock="Right" Padding="8,2" Content="×" ToolTip="Close Pilot"/><TextBlock FontSize="14" FontWeight="SemiBold" VerticalAlignment="Center" Text="Ally Pilot"/></DockPanel>
<ScrollViewer MaxHeight="172" VerticalScrollBarVisibility="Auto"><TextBlock Name="Reply" TextWrapping="Wrap" Foreground="#E3E7EF" FontSize="13" Margin="0,10,0,10"/></ScrollViewer>
<Button Name="Files" Visibility="Collapsed" Content="Show video and scene in folder" Margin="0,0,0,8"/>
<TextBox Name="Input" MaxLength="1500" Background="#2C2D31" Foreground="White" CaretBrush="White" BorderThickness="0" Padding="10" TextWrapping="Wrap" MaxHeight="96" VerticalScrollBarVisibility="Auto" FontSize="14" ToolTip="Type a message and press Enter" AutomationProperties.Name="Message Ally"/>
<StackPanel Orientation="Horizontal" Margin="0,10,0,0">
<Button Name="Mic" Content="Speak" Margin="0,0,5,0"/><Button Name="Tools" Content="Details" Margin="0,0,5,0"/><Button Name="Send" Background="#255748" Content="Send"/><Button Name="Approve" Background="#276BB7" Margin="5,0,0,0" Content="Approve" Visibility="Collapsed"/>
</StackPanel></StackPanel></Border>
</StackPanel></Window>
"@
$win=[Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $x))
foreach($name in 'Card','Orb','Pill','State','Input','Reply','Stop','Close','Send','Files','Approve','Tools','Mic'){Set-Variable -Name ("ui"+$name) -Value $win.FindName($name)}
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
[PilotPipe]::Start()
$timer=New-Object Windows.Threading.DispatcherTimer
$timer.Interval=[TimeSpan]::FromMilliseconds(95)
$timer.Add_Tick({
 $line=''
 while([PilotPipe]::Lines.TryDequeue([ref]$line)){
  if($line -eq 'exit'){$win.Close();return}
  $msg=$line|ConvertFrom-Json
  if($msg.close){$win.Close();return}
  $uiState.Text=$msg.status
  $uiReply.Text=$msg.detail
  $uiPill.ToolTip=$msg.detail
  $uiOrb.ToolTip=if($msg.caption){$msg.caption}else{'Ally Pilot · Click to type or drag to move'}
  $uiFiles.Visibility=if($msg.files){'Visible'}else{'Collapsed'}
  $uiApprove.Visibility=if($msg.token){'Visible'}else{'Collapsed'}
  if(($msg.token -and $msg.token -ne $script:token) -or $msg.expand){Show-PilotCard $true}
  $script:token=$msg.token
 }
 $scale=if($uiState.Text -match 'Listening|Working'){.96+.04*[math]::Sin([DateTime]::Now.TimeOfDay.TotalSeconds*4)}else{1}
 $uiOrb.RenderTransform.ScaleX=$scale;$uiOrb.RenderTransform.ScaleY=$scale
})
$timer.Start()
$win.Add_ContentRendered({Emit-PilotEvent 'ready'})
[void]$win.ShowDialog()
$timer.Stop()
