import UIKit
import WebKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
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
    func userContentController(_ controller:WKUserContentController, didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, trusted(message.frameInfo.request.url), !loading,
              let body = message.body as? [String:Any], let id = body["doc"] as? String,
              id.range(of:"^[a-f0-9]{24}$",options:.regularExpression) != nil,
              let share = body["share"] as? Bool, let original = body["original"] as? Bool,
              let url = URL(string:"api/docs/\(id)/download?original=\(original)", relativeTo:base)?.absoluteURL else { return }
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
