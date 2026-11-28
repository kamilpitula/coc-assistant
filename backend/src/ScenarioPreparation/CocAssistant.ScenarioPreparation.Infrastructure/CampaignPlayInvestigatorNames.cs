namespace CocAssistant.ScenarioPreparation.Infrastructure;

/// <summary>Adapts Campaign Play's <see cref="ApprovedInvestigatorQuery"/> to Scenario Preparation's port (ADR 0008, ADR 0013).</summary>
public sealed class CampaignPlayInvestigatorNames : IInvestigatorNames
{
    private readonly ApprovedInvestigatorQuery _query;

    public CampaignPlayInvestigatorNames(ApprovedInvestigatorQuery query)
    {
        _query = query;
    }

    public async Task<IReadOnlyDictionary<Guid, string>> ApprovedNamesAsync(Guid campaignId, CancellationToken cancellationToken) =>
        (await _query.ListAsync(campaignId, cancellationToken)).ToDictionary(investigator => investigator.InvestigatorId, investigator => investigator.Name);
}
