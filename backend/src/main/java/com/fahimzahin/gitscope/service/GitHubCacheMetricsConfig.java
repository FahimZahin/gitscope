package com.fahimzahin.gitscope.service;

import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class GitHubCacheMetricsConfig {
    @Bean
    SmartInitializingSingleton githubCacheMetrics(MeterRegistry registry, GitHubProfileService profiles,
            GitHubRepositoryService repositories, GitHubContributionService contributions, GitHubCommitActivityService commits, GitHubOrganizationService organizations, GitHubRepositoryCommitService repositoryCommits, GitHubRepositoryReleaseService repositoryReleases, GitHubRepositoryWorkService repositoryWork, GitHubRepositoryLanguageService repositoryLanguages, GitHubRepositoryMetadataService repositoryMetadata) {
        // Register only once all singleton beans are constructed; avoid a registry initialization cycle.
        return () -> {
            profiles.bindCacheMetrics(registry);
            repositories.bindCacheMetrics(registry);
            contributions.bindCacheMetrics(registry);
            commits.bindCacheMetrics(registry);
            organizations.bindCacheMetrics(registry);
            repositoryCommits.bindCacheMetrics(registry);
            repositoryReleases.bindCacheMetrics(registry);
            repositoryWork.bindCacheMetrics(registry);
            repositoryLanguages.bindCacheMetrics(registry);
            repositoryMetadata.bindCacheMetrics(registry);
        };
    }
}
