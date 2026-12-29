import ExpoModulesCore
import Foundation

public class AppUrlSchemesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SafeMediAppUrlSchemes")

    Constant("schemes") {
      let urlTypes = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]]
      return (urlTypes ?? []).flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] }
    }
  }
}
