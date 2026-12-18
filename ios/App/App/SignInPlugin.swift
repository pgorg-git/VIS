import AuthenticationServices
import Capacitor
import UIKit

/// Sign in with Apple (native sheet) and a secure login window for Google (src/oauth.ts).
/// - `apple`: shows the system "Sign in with Apple" sheet and returns the ID token,
///   which the web app hands to Supabase (signInWithIdToken). Needs the capability
///   "Sign in with Apple" (App.entitlements: com.apple.developer.applesignin).
/// - `web`: opens the Supabase login page in ASWebAuthenticationSession (Google does
///   not allow logins inside app web views) and returns the callback URL with the session.
@objc(SignInPlugin)
public class SignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate,
    ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "SignInPlugin"
    public let jsName = "SignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "web", returnType: CAPPluginReturnPromise)
    ]

    private var appleCall: CAPPluginCall?
    private var session: ASWebAuthenticationSession?

    private var anchor: ASPresentationAnchor {
        bridge?.viewController?.view.window ?? UIApplication.shared.connectedScenes
            .compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
    }

    // MARK: Sign in with Apple

    @objc func apple(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else { call.reject("nonce missing"); return }
        DispatchQueue.main.async {
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.appleCall = call
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { anchor }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = appleCall else { return }
        appleCall = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let token = String(data: tokenData, encoding: .utf8) else {
            call.reject("no identity token")
            return
        }
        var result: [String: Any] = ["idToken": token]
        if let given = credential.fullName?.givenName { result["givenName"] = given }
        if let family = credential.fullName?.familyName { result["familyName"] = family }
        call.resolve(result)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = appleCall else { return }
        appleCall = nil
        if let e = error as? ASAuthorizationError, e.code == .canceled {
            call.reject("cancelled")
        } else {
            call.reject(error.localizedDescription)
        }
    }

    // MARK: Secure login window (Google)

    @objc func web(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw), url.scheme == "https",
              let scheme = call.getString("scheme"), !scheme.isEmpty else {
            call.reject("bad url")
            return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callback, error in
                self?.session = nil
                if let callback = callback {
                    call.resolve(["url": callback.absoluteString])
                } else if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
                    call.reject("cancelled")
                } else {
                    call.reject(error?.localizedDescription ?? "failed")
                }
            }
            session.presentationContextProvider = self
            // shares the Safari sign-in, so people already signed in to Google don't type again
            session.prefersEphemeralWebBrowserSession = false
            self.session = session
            if !session.start() { self.session = nil; call.reject("could not start") }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor }
}
