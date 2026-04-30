using { ic.request as db } from '../db/schema';

@path: '/intercompany'
service IntercompanyService {

  /**
   * IC Requests - full CRUD for requesters
   */
  entity ICRequests as projection on db.ICRequest
    actions {
      action submitRequest()     returns ICRequests;
      action approveL1(comment : String)         returns ICRequests;
      action rejectL1(rejectionReason : String)  returns ICRequests;
      action approveL2(comment : String)         returns ICRequests;
      action rejectL2(rejectionReason : String)  returns ICRequests;
    };

  /**
   * Provision Batches - managed via ICRequests composition
   */
  entity ProvisionBatches as projection on db.ProvisionBatch;

  /**
   * ADI Header - read-only, system-managed
   */
  @readonly
  entity ADIHeaders as projection on db.ADIHeader;

  /**
   * ADI Line Items - read-only, system-managed
   */
  @readonly
  entity ADILineItems as projection on db.ADILineItem;

}
