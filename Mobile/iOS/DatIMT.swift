import UserNotifications
import UIKit
import WebKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler complete: @escaping (UNNotificationPresentationOptions) -> Void) {
        complete([.banner, .list, .sound])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler complete: @escaping () -> Void) {
        DispatchQueue.main.async {
            (self.window?.rootViewController as? Workspace)?.openStock()
            complete()
        }
    }
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        let win = UIWindow(frame: UIScreen.main.bounds)
        win.rootViewController = Workspace()
        win.makeKeyAndVisible()
        window = win
        return true
    }
}

final class Workspace: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, URLSessionTaskDelegate {
    private let base = URL(string:"https://datimt-scan-v2.onrender.com/")!
    private var web: WKWebView!
    private var loading = false
    private let temp = FileManager.default.temporaryDirectory.appendingPathComponent("DatIMT", isDirectory:true)
    override func viewDidLoad() {
        super.viewDidLoad()
        try? FileManager.default.removeItem(at:temp)
        let c = WKWebViewConfiguration()
        c.userContentController.add(self, name:"DatIMTNative")
        c.userContentController.add(self, name:"IMTReports")
        c.userContentController.add(self, name:"IMTReminders")
        c.userContentController.add(self, name:"IMTAlerts")
        web = WKWebView(frame:.zero,configuration:c)
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.translatesAutoresizingMaskIntoConstraints = false
        view.backgroundColor = .systemBackground
        view.addSubview(web)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo:area.topAnchor),
            web.bottomAnchor.constraint(equalTo:area.bottomAnchor),
            web.leadingAnchor.constraint(equalTo:area.leadingAnchor),
            web.trailingAnchor.constraint(equalTo:area.trailingAnchor)
        ])
        web.load(URLRequest(url:base))
    }
    private func trusted(_ u: URL?) -> Bool {
        guard let u = u else { return false }
        return u.scheme == "https" && u.host == base.host && (u.port == nil || u.port == 443)
    }
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let filePreview = action.targetFrame?.isMainFrame == false && action.request.url?.scheme == "blob"
        decisionHandler(trusted(action.request.url) || filePreview ? .allow : .cancel)
    }
    private func alert(_ message:String, retry:Bool = false) {
        let a = UIAlertController(title:"IMT Management", message:message, preferredStyle:.alert)
        if retry {
            a.addAction(UIAlertAction(title:"Thử lại", style:.default) { _ in self.web.load(URLRequest(url:self.base)) })
        }
        a.addAction(UIAlertAction(title:"Đóng", style:.cancel))
        present(a, animated:true)
    }
    func webView(_ view:WKWebView, didFailProvisionalNavigation navigation:WKNavigation!, withError error:Error) {
        if (error as NSError).code != NSURLErrorCancelled { alert("Không thể kết nối. Kiểm tra Internet.",retry:true) }
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { view.reload() }
    func urlSession(_ session:URLSession, task:URLSessionTask, willPerformHTTPRedirection response:HTTPURLResponse, newRequest request:URLRequest, completionHandler:@escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
    private var remindersRevision = 0
    private func reminders(_ body: [String: Any]) {
        guard let rows = body["rows"] as? [[String: Any]], rows.count <= 400 else { return }
        let center = UNUserNotificationCenter.current()
        let ask = (body["ask"] as? Bool) == true
        remindersRevision += 1
        let revision = remindersRevision
        let update: (Bool) -> Void = { [weak self] allowed in
            DispatchQueue.main.async {
                guard let self = self, revision == self.remindersRevision else { return }
                // This app reserves all its local notifications for stock reminders.
                center.removeAllPendingNotificationRequests()
                if rows.isEmpty { center.removeAllDeliveredNotifications() }
                guard allowed else {
                    if ask { self.alert("Cho phép IMT Management gửi thông báo trong Cài đặt.") }
                    return
                }
                let now = Date().timeIntervalSince1970
                var times: [(TimeInterval,String)] = []
                for row in rows {
                    guard let id = row["id"] as? String,
                          id.range(of:"^[a-f0-9]{24}$", options:.regularExpression) != nil,
                          let ms = (row["due"] as? NSNumber)?.doubleValue else { continue }
                    let due = ms / 1000
                    let first = max(0, Int(ceil((now - due) / 86400)))
                    for day in first...(first+2) {
                        times.append((max(2, due + Double(day)*86400 - now), "loan."+id+"."+String(day)))
                    }
                }
                for (delay,key) in times.sorted(by: { $0.0 < $1.0 }).prefix(60) {
                    let content = UNMutableNotificationContent()
                    content.threadIdentifier = "imt.stock"
                    content.title = "Quá hạn trả đồ"
                    content.body = "Trả đồ về kho. Chạm để mở phiếu mượn."
                    content.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue:"imt_return.wav"))
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval:delay,repeats:false)
                    center.add(UNNotificationRequest(identifier:key,content:content,trigger:trigger)) { error in
                        if error != nil && ask {
                            DispatchQueue.main.async { self.alert("Không thể hẹn giờ. Vui lòng kiểm tra quyền thông báo.") }
                        }
                    }
                }
            }
        }
        if ask && !rows.isEmpty {
            center.requestAuthorization(options:[.alert,.sound]) { granted,_ in update(granted) }
        } else {
            center.getNotificationSettings { s in
                update(s.authorizationStatus == .authorized || s.authorizationStatus == .provisional)
            }
        }
    }
    func openStock() {
        loadViewIfNeeded()
        if let target = URL(string:"?stock=1",relativeTo:base)?.absoluteURL {
            web.load(URLRequest(url:target))
        }
    }
    private func sendTestAlert() {
        let center=UNUserNotificationCenter.current()
        center.requestAuthorization(options:[.alert,.sound]) { allowed,_ in
            guard allowed else {
                DispatchQueue.main.async { self.alert("Cho phép thông báo và biểu ngữ trong Cài đặt.") }
                return
            }
            let content=UNMutableNotificationContent()
            content.title="IMT Management"
            content.body="Thử nhắc trả đồ về kho · Chạm để mở Kho."
            content.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue:"imt_return.wav"))
            content.threadIdentifier="imt.stock"
            center.add(UNNotificationRequest(identifier:"imt.test",content:content,trigger:nil)) { error in
                if error != nil { DispatchQueue.main.async { self.alert("Chưa gửi được thông báo thử.") } }
            }
        }
    }
    func userContentController(_ controller:WKUserContentController, didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, trusted(message.frameInfo.request.url) else { return }
        if message.name == "IMTAlerts", let action=message.body as? String {
            if action=="test" {sendTestAlert()}
            if action=="settings", let url=URL(string:UIApplication.openNotificationSettingsURLString) {
                UIApplication.shared.open(url)
            }
            return
        }
        if message.name == "IMTReminders", let info = message.body as? [String:Any] {
            reminders(info)
            return
        }
        guard !loading,
              let body = message.body as? [String:Any], let id = body["doc"] as? String,
              id.range(of:"^[a-f0-9]{24}$",options:.regularExpression) != nil,
              let share = body["share"] as? Bool, let original = body["original"] as? Bool else { return }
        var path = "api/docs/\(id)/download?original=\(original)"
        if message.name == "IMTReports" {
            guard let format = body["report"] as? String, ["pdf","xlsx"].contains(format) else { return }
            path = "api/project-reports/\(id)/\(format)"
        }
        guard let url = URL(string:path, relativeTo:base)?.absoluteURL else { return }
        loading = true
        web.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            let auth = cookies.filter { $0.domain == self.base.host && $0.name == "datimt_session" }
            var request = URLRequest(url:url)
            request.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with:auth)
            let conf = URLSessionConfiguration.ephemeral
            conf.httpShouldSetCookies = false
            let session = URLSession(configuration:conf, delegate:self, delegateQueue:.main)
            session.dataTask(with:request) { data, response, error in
                DispatchQueue.main.async {
                    self.loading = false
                    guard let data = data, let http = response as? HTTPURLResponse,
                          http.statusCode == 200, self.trusted(http.url),
                          let ext = ["application/pdf":"pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx"][http.mimeType ?? ""] else {
                        self.alert("Không tải được tệp. Kiểm tra kết nối và đăng nhập lại nếu cần.")
                        return
                    }
                    do {
                        let dir = self.temp.appendingPathComponent(UUID().uuidString, isDirectory:true)
                        try FileManager.default.createDirectory(at:dir, withIntermediateDirectories:true)
                        var name = (http.suggestedFilename ?? "").replacingOccurrences(of:"/",with:"-")
                        if !name.hasSuffix("."+ext) || name.hasPrefix(".") || name.utf8.count > 220 { name = "IMT Management."+ext }
                        let file = dir.appendingPathComponent(name)
                        try data.write(to:file,options:[.atomic,.completeFileProtection])
                        if share {
                            let sheet = UIActivityViewController(activityItems:[file],applicationActivities:nil)
                            sheet.popoverPresentationController?.sourceView = self.view
                            sheet.popoverPresentationController?.sourceRect = CGRect(x:self.view.bounds.midX,y:self.view.bounds.midY,width:1,height:1)
                            self.present(sheet,animated:true)
                        } else {
                            self.present(UIDocumentPickerViewController(forExporting:[file],asCopy:true),animated:true)
                        }
                    } catch { self.alert("Không thể lưu tệp.") }
                }
            }.resume()
            session.finishTasksAndInvalidate()
        }
    }
}
