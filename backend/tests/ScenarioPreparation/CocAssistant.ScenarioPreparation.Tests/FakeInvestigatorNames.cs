namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>An <see cref="IInvestigatorNames"/> with no Approved Investigators, unless names are registered.</summary>
public sealed class FakeInvestigatorNames : IInvestigatorNames
{
    private readonly Dictionary<Guid, IReadOnlyDictionary<Guid, string>> _namesByCampaign = new();

    public void Register(Guid campaignId, IReadOnlyDictionary<Guid, string> names) => _namesByCampaign[campaignId] = names;

    public Task<IReadOnlyDictionary<Guid, string>> ApprovedNamesAsync(Guid campaignId, CancellationToken cancellationToken) =>
        Task.FromResult(_namesByCampaign.TryGetValue(campaignId, out var names) ? names : (IReadOnlyDictionary<Guid, string>)new Dictionary<Guid, string>());
}
