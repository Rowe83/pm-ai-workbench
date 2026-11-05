import type { Metadata } from "next"
import Script from "next/script"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

export const metadata: Metadata = {
  title: "PM AI 工作台",
  description: "面向产品经理的一站式 AI 工作台",
}

/**
 * Browser extensions often stamp attributes onto <html>/<body> before React
 * hydrates (e.g. data-ries-content-script). React 19 still reports those as
 * mismatches even with suppressHydrationWarning — strip known ones early.
 */
const STRIP_EXTENSION_ATTRS_SCRIPT = `(function(){
  var ATTRS=[
    "data-ries-content-script",
    "cz-shortcut-listen",
    "data-new-gr-c-s-check-loaded",
    "data-gr-ext-installed",
    "data-lt-installed",
    "bis_skin_checked"
  ];
  function strip(el){
    if(!el||!el.removeAttribute)return;
    for(var i=0;i<ATTRS.length;i++)el.removeAttribute(ATTRS[i]);
  }
  strip(document.documentElement);
  strip(document.body);
  try{
    var obs=new MutationObserver(function(){
      strip(document.documentElement);
      strip(document.body);
    });
    obs.observe(document.documentElement,{attributes:true,attributeFilter:ATTRS});
    if(document.body)obs.observe(document.body,{attributes:true,attributeFilter:ATTRS});
    setTimeout(function(){obs.disconnect()},5000);
  }catch(e){}
})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <Script
          id="strip-extension-attrs"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: STRIP_EXTENSION_ATTRS_SCRIPT }}
        />
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  )
}
