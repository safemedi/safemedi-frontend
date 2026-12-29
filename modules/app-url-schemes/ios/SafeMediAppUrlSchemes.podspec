Pod::Spec.new do |s|
  s.name = 'SafeMediAppUrlSchemes'
  s.version = '1.0.0'
  s.summary = 'Exposes the URL schemes registered in the SafeMedi iOS app bundle.'
  s.homepage = 'https://github.com/safemedi/safemedi-frontend'
  s.license = { :type => 'Unlicensed' }
  s.author = 'SafeMedi'
  s.source = { :git => 'https://github.com/safemedi/safemedi-frontend.git' }
  s.platform = :ios, '15.1'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
