import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export default function Home() {
  return (
    <div className="container mx-auto p-8 max-w-4xl">
      <h1 className="text-3xl font-bold mb-8">AI Data Catalog</h1>
      
      <div className="space-y-8">
        <section>
          <h2 className="text-2xl font-semibold mb-4">Dataset Documentation</h2>
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="item-1">
              <AccordionTrigger>Customer Data Schema</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p><strong>Description:</strong> Customer demographic and profile information</p>
                  <p><strong>Source:</strong> CRM System</p>
                  <p><strong>Update Frequency:</strong> Daily</p>
                  <p><strong>Fields:</strong> customer_id, name, email, created_at, last_login</p>
                </div>
              </AccordionContent>
            </AccordionItem>
            
            <AccordionItem value="item-2">
              <AccordionTrigger>Sales Transactions</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p><strong>Description:</strong> All sales transaction records</p>
                  <p><strong>Source:</strong> E-commerce Platform</p>
                  <p><strong>Update Frequency:</strong> Real-time</p>
                  <p><strong>Fields:</strong> transaction_id, customer_id, amount, product_id, timestamp</p>
                </div>
              </AccordionContent>
            </AccordionItem>
            
            <AccordionItem value="item-3">
              <AccordionTrigger>Product Catalog</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p><strong>Description:</strong> Complete product inventory and metadata</p>
                  <p><strong>Source:</strong> Product Management System</p>
                  <p><strong>Update Frequency:</strong> Hourly</p>
                  <p><strong>Fields:</strong> product_id, name, category, price, stock_quantity</p>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-4">Data Quality Reports</h2>
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="quality-1">
              <AccordionTrigger>Data Completeness Report</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p><strong>Status:</strong> ✅ Passed</p>
                  <p><strong>Completeness Score:</strong> 98.5%</p>
                  <p><strong>Missing Fields:</strong> 2 records missing email addresses</p>
                  <p><strong>Last Checked:</strong> 2 hours ago</p>
                </div>
              </AccordionContent>
            </AccordionItem>
            
            <AccordionItem value="quality-2">
              <AccordionTrigger>Data Freshness Report</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p><strong>Status:</strong> ⚠️ Warning</p>
                  <p><strong>Freshness Score:</strong> 87%</p>
                  <p><strong>Stale Records:</strong> 45 records older than 24 hours</p>
                  <p><strong>Last Updated:</strong> 1 hour ago</p>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      </div>
    </div>
  );
}
