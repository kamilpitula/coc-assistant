namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>
/// Consumer-owned port (ADR 0008) onto Campaign Play: the names of the Campaign's Approved Investigators for Mention
/// resolution (specs/mentions/spec.md, Resolution). Only Approved Investigators resolve; anyone else resolves to null.
/// </summary>
public interface IInvestigatorNames
{
    Task<IReadOnlyDictionary<Guid, string>> ApprovedNamesAsync(Guid campaignId, CancellationToken cancellationToken);
}
